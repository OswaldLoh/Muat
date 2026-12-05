import 'server-only'
import { type Document, getBounds, NodeIO } from '@gltf-transform/core'
import { center, dedup, prune, simplify, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import type { ModelProcessor, NormalizedModel } from '@/application/ports/model-processor'

/**
 * Triangle budget per furniture model. Image-to-3D output can have millions of faces, which makes
 * the browser viewport lag even with one item; furniture seen at room scale looks the same at this size.
 */
const MAX_TRIANGLES = 120_000

function triangleCount(document: Document): number {
  let total = 0
  for (const mesh of document.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices()
      const position = prim.getAttribute('POSITION')
      total += Math.floor((indices ? indices.getCount() : (position?.getCount() ?? 0)) / 3)
    }
  }
  return total
}

/**
 * Hi3D serves models (often 30 MB) from a CDN in China, far from the server: a connection can drop
 * mid-download. Each try has a time limit, and one failed try is retried.
 */
async function download(url: string, tries = 2): Promise<Uint8Array> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(50_000) })
      if (!response.ok) throw new Error(`Downloading model failed: HTTP ${response.status}`)
      return new Uint8Array(await response.arrayBuffer())
    } catch (error) {
      if (attempt >= tries) throw error
    }
  }
}

/**
 * Expects a binary glTF (.glb). Moves the pivot to the bottom centre so the model stands on
 * the floor at its position, simplifies heavy meshes, and removes duplicate and unused data.
 */
export class GltfTransformModelProcessor implements ModelProcessor {
  private readonly io = new NodeIO()

  async normalize(input: { sourceUrl: string }): Promise<NormalizedModel> {
    return this.normalizeBytes({ bytes: await download(input.sourceUrl) })
  }

  async normalizeBytes(input: { bytes: Uint8Array }): Promise<NormalizedModel> {
    const document = await this.io.readBinary(input.bytes)
    await document.transform(center({ pivot: 'below' }), dedup())

    const triangles = triangleCount(document)
    if (triangles > MAX_TRIANGLES) {
      await MeshoptSimplifier.ready
      await document.transform(
        weld(),
        simplify({ simplifier: MeshoptSimplifier, ratio: MAX_TRIANGLES / triangles, error: 0.002 }),
      )
    }
    await document.transform(prune())

    const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0]
    if (!scene) throw new Error('Model has no scene')
    const { min, max } = getBounds(scene)
    // glTF is Y-up: x = width, z = depth, y = height. Values are in the model's own units;
    // the editor only uses them to stretch the model to the furniture's real dimensions.
    const nativeSize = { w: max[0] - min[0], d: max[2] - min[2], h: max[1] - min[1] }
    return { glb: await this.io.writeBinary(document), nativeSize }
  }
}
