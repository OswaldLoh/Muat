import { Document, NodeIO } from '@gltf-transform/core'
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'
import { GltfTransformModelProcessor } from './gltf-transform-model-processor'

vi.mock('server-only', () => ({}))

/** A flat n×n grid (2·n² triangles) with one large texture: stands in for heavy image-to-3D output. */
async function heavyGlb(n: number, texture: number): Promise<Uint8Array> {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const positions = new Float32Array((n + 1) * (n + 1) * 3)
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) positions.set([x / n, Math.sin(x / 7) * 0.05, y / n], (y * (n + 1) + x) * 3)
  const uvs = new Float32Array((n + 1) * (n + 1) * 2)
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) uvs.set([x / n, y / n], (y * (n + 1) + x) * 2)
  const indices = new Uint32Array(n * n * 6)
  let k = 0
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = y * (n + 1) + x
      indices.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], k)
      k += 6
    }
  // Noise, not a flat colour: prune() removes solid-colour textures.
  const raw = Buffer.alloc(texture * texture * 3)
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24
  const png = await sharp(raw, { raw: { width: texture, height: texture, channels: 3 } }).png().toBuffer()
  const tex = doc.createTexture('base').setImage(new Uint8Array(png)).setMimeType('image/png')
  const material = doc.createMaterial().setBaseColorTexture(tex)
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uvs).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer))
    .setMaterial(material)
  const mesh = doc.createMesh().addPrimitive(prim)
  doc.createScene().addChild(doc.createNode().setMesh(mesh))
  return new NodeIO().writeBinary(doc)
}

describe('GltfTransformModelProcessor', () => {
  it('simplifies heavy meshes and downsizes large textures', async () => {
    const input = await heavyGlb(300, 2048) // 180,000 triangles, 2048px texture
    const { glb } = await new GltfTransformModelProcessor().normalizeBytes({ bytes: input })

    const out = await new NodeIO().readBinary(glb)
    let triangles = 0
    for (const prim of out.getRoot().listMeshes().flatMap(m => m.listPrimitives())) triangles += (prim.getIndices()?.getCount() ?? 0) / 3
    expect(triangles).toBeLessThanOrEqual(35_000)

    const [tex] = out.getRoot().listTextures()
    const { width, height } = await sharp(Buffer.from(tex.getImage()!)).metadata()
    expect(Math.max(width!, height!)).toBeLessThanOrEqual(1024)
  }, 60_000)
})
