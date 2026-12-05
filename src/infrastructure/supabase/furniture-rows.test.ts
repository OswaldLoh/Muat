import { describe, expect, it } from 'vitest'
import { item, roomWithDoor } from '@/test/fixtures'
import type { Furniture } from '@/domain/plan/plan'
import type { Project } from '@/domain/project/project'
import { joinFurniture, splitFurniture, toProject, toSaveArgs, type PlacementWithItem, type ProjectRowWithFurniture } from './furniture-rows'

const sofa = item('sofa', {
  at: { x: 120, y: 80 },
  name: 'Sofa',
  rotationDeg: 90,
  elevation: 5,
  locked: true,
  modelUrl: 'https://x/models/sofa.glb',
  generationJobId: 'job-1',
  sourceImageUrl: 'https://x/uploads/sofa.jpg',
  priceRM: 1299,
  sellerUrl: 'https://shop.example/sofa',
})
const lamp = item('lamp', { at: { x: 300, y: 200 }, name: 'Lamp' })

const project = (furniture: Furniture[]): Project => ({
  id: '0b9f6f3e-4c1a-4a43-9d55-1f6a2b7c9e10',
  name: 'Living room',
  kind: 'room',
  plan: { ...roomWithDoor(), furniture },
  ownerId: null,
  shareToken: 'tok',
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-05T00:00:00Z'),
})

/** What the database would hand back after save_project() with these arguments. */
function roundTrip(p: Project, library: Record<string, PlacementWithItem['furniture_items']> = {}): Project {
  const args = toSaveArgs(p)
  const items = new Map(Object.entries(library))
  for (const i of args.p_items) if (i.owned || !items.has(i.id)) items.set(i.id, { ...i })
  const row: ProjectRowWithFurniture = {
    ...args.p_project,
    project_furniture: args.p_placements.map(pl => ({ ...pl, furniture_items: items.get(pl.furniture_item_id) ?? null })),
  }
  return toProject(JSON.parse(JSON.stringify(row)))
}

describe('furniture rows', () => {
  it('stores the plan without furniture and restores every field on load', () => {
    const p = project([sofa, lamp])
    expect(toSaveArgs(p).p_project.plan.furniture).toEqual([])
    const back = roundTrip(p)
    expect(back.plan.furniture).toEqual([
      { ...sofa, itemId: 'sofa' },
      { ...lamp, itemId: 'lamp' },
    ])
    expect(back.plan.walls).toEqual(p.plan.walls)
    expect(back.plan.openings).toEqual(p.plan.openings)
    expect(back.name).toBe(p.name)
    expect(back.shareToken).toBe('tok')
    expect(back.updatedAt.toISOString()).toBe(p.updatedAt.toISOString())
  })

  it('saves and restores the category and remark of an item added with them', () => {
    const beanBag: Furniture = { ...lamp, id: 'bag', name: 'Bean bag', category: 'Other', remark: 'Bean bag' }
    expect(splitFurniture([beanBag]).items[0]).toMatchObject({ category: 'Other', remark: 'Bean bag' })
    expect(roundTrip(project([beanBag])).plan.furniture[0]).toMatchObject({ category: 'Other', remark: 'Bean bag' })
  })

  it('keeps the order items were placed in', () => {
    const shuffled: PlacementWithItem[] = splitFurniture([sofa, lamp]).placements.map(pl => ({ ...pl, furniture_items: null })).reverse()
    expect(joinFurniture(shuffled).map(f => f.id)).toEqual(['sofa', 'lamp'])
  })

  it('makes a new item its own library entry, owned by its placement', () => {
    const { items, placements } = splitFurniture([sofa])
    expect(items).toEqual([expect.objectContaining({ id: 'sofa', owned: true, model_url: sofa.modelUrl, price_rm: 1299 })])
    expect(placements[0]).toMatchObject({ id: 'sofa', furniture_item_id: 'sofa', x: 120, y: 80, rotation_deg: 90, elevation: 5, locked: true })
  })

  it('keeps per-project name, size and price on a reused item without touching the library entry', () => {
    const reused: Furniture = { ...sofa, id: 'sofa-copy', itemId: 'sofa', name: 'Our sofa', dims: { w: 210, d: 90, h: 80 }, priceRM: 999 }
    const { items, placements } = splitFurniture([reused])
    expect(items).toEqual([expect.objectContaining({ id: 'sofa', owned: false })])
    expect(placements[0]).toMatchObject({ furniture_item_id: 'sofa', name: 'Our sofa', w: 210, price_rm: 999 })
    const library = { sofa: { ...splitFurniture([sofa]).items[0] } }
    const back = roundTrip(project([reused]), library).plan.furniture[0]
    expect(back).toMatchObject({ id: 'sofa-copy', itemId: 'sofa', name: 'Our sofa', priceRM: 999, modelUrl: sofa.modelUrl })
  })

  it('sends one row per library item, the owner winning and copies filling gaps', () => {
    const owner: Furniture = { ...lamp, itemId: 'lamp' }
    const copy: Furniture = { ...lamp, id: 'lamp-2', itemId: 'lamp', modelUrl: 'https://x/models/lamp.glb' }
    const { items, placements } = splitFurniture([copy, owner])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: 'lamp', owned: true, model_url: 'https://x/models/lamp.glb' })
    expect(placements.map(p => p.furniture_item_id)).toEqual(['lamp', 'lamp'])
  })

  it('reads furniture from the plan JSON when it was saved before the furniture tables', () => {
    const row: ProjectRowWithFurniture = { ...toSaveArgs(project([])).p_project, plan: { ...roomWithDoor(), furniture: [lamp] }, project_furniture: [] }
    expect(toProject(row).plan.furniture).toEqual([lamp])
    const withBoth: ProjectRowWithFurniture = { ...row, project_furniture: toSaveArgs(project([sofa])).p_placements.map(p => ({ ...p, furniture_items: null })) }
    expect(toProject(withBoth).plan.furniture).toEqual([lamp])
  })

  it('treats a missing kind or furniture relation as an empty room', () => {
    const row = { ...toSaveArgs(project([])).p_project, kind: null }
    const p = toProject(row)
    expect(p.kind).toBe('room')
    expect(p.plan.furniture).toEqual([])
  })

  it('keeps wall mounting through a save and load, without leaking the metadata into the plan', () => {
    const clock = item('clock', { at: { x: 200, y: 2 }, placement: 'wall', mountKind: 'clock', elevation: 165 })
    const args = toSaveArgs(project([lamp, clock]))
    expect(args.p_project.plan.wallItems).toEqual({ clock: { placement: 'wall', mountKind: 'clock' } })
    const loaded = toProject({ ...args.p_project, project_furniture: args.p_placements.map(p => ({ ...p, furniture_items: null })) })
    expect(loaded.plan.furniture.find(f => f.id === 'clock')).toMatchObject({ placement: 'wall', mountKind: 'clock' })
    expect(loaded.plan.furniture.find(f => f.id === 'lamp')?.placement).toBeUndefined()
    expect('wallItems' in loaded.plan).toBe(false)
  })
})
