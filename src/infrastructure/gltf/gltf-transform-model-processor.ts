import 'server-only'
import { getBounds, NodeIO } from '@gltf-transform/core'
import { center, dedup, prune } from '@gltf-transform/functions'
import type { ModelProcessor } from '@/application/ports/model-processor'

/**
 * Expects a binary glTF (.glb). Moves the pivot to the bottom centre so the model stands on
 * the floor at its position, and removes duplicate and unused data.
 */
export class GltfTransformModelProcessor implements ModelProcessor {
  private readonly io = new NodeIO()

  async normalize(input: { sourceUrl: string }) {
    const response = await fetch(input.sourceUrl)
    if (!response.ok) throw new Error(`Downloading model failed: HTTP ${response.status}`)
    const document = await this.io.readBinary(new Uint8Array(await response.arrayBuffer()))

    await document.transform(center({ pivot: 'below' }), dedup(), prune())

    const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0]
    if (!scene) throw new Error('Generated model has no scene')
    const { min, max } = getBounds(scene)
    // glTF is Y-up: x = width, z = depth, y = height. Values are in the model's own units;
    // the editor only uses them to stretch the model to the furniture's real dimensions.
    const nativeSize = { w: max[0] - min[0], d: max[2] - min[2], h: max[1] - min[1] }

    return { glb: await this.io.writeBinary(document), nativeSize }
  }
}
