import { describe, expect, it } from 'vitest'
import { InvalidStateError, NotFoundError, ValidationError } from '../shared/errors'
import { item, roomWithDoor } from '@/test/fixtures'
import {
  addFurniture,
  addOpening,
  assertValidPlan,
  attachModel,
  moveFurniture,
  removeWall,
  rotateFurniture,
  setFurnitureLocked,
  updateOpening,
  updateWall,
} from './plan-operations'

describe('plan operations', () => {
  it('never mutates the input plan', () => {
    const plan = addFurniture(roomWithDoor(), item('sofa', { at: { x: 200, y: 150 } }))
    const moved = moveFurniture(plan, 'sofa', { x: 100, y: 100 })
    expect(plan.furniture[0].position).toEqual({ x: 200, y: 150 })
    expect(moved.furniture[0].position).toEqual({ x: 100, y: 100 })
  })

  it('rejects openings past the end of the wall or overlapping another opening', () => {
    const plan = roomWithDoor()
    const window = { id: 'win', wallId: 'w0', kind: 'window' as const, offset: 350, width: 100, height: 120, sill: 90 }
    expect(() => addOpening(plan, window)).toThrow(ValidationError)
    expect(() => addOpening(plan, { ...window, offset: 100 })).toThrow(/overlaps/)
  })

  it('requires a swing on doors only', () => {
    const plan = roomWithDoor()
    expect(() =>
      addOpening(plan, { id: 'd2', wallId: 'w1', kind: 'door', offset: 10, width: 80, height: 210, sill: 0 }),
    ).toThrow(ValidationError)
  })

  it('keeps a door or window model, but refuses one on a plain opening', () => {
    const plan = roomWithDoor()
    const door = plan.openings.find(o => o.kind === 'door')!
    const model = { presetId: 'p1', name: 'Oak door', modelUrl: 'https://x/models/door.glb' }
    expect(updateOpening(plan, { ...door, model }).openings.find(o => o.id === door.id)?.model).toEqual(model)
    const gap = addOpening(plan, { id: 'gap', wallId: 'w1', kind: 'opening', offset: 10, width: 90, height: 210, sill: 0 })
    expect(() => updateOpening(gap, { ...gap.openings.find(o => o.id === 'gap')!, model })).toThrow(ValidationError)
  })

  it('removes a wall together with its openings', () => {
    const plan = removeWall(roomWithDoor(), 'w0')
    expect(plan.walls).toHaveLength(3)
    expect(plan.openings).toHaveLength(0)
  })

  it('refuses to move a locked item but still lets the model be attached', () => {
    let plan = addFurniture(roomWithDoor(), item('sofa', { at: { x: 200, y: 150 } }))
    plan = setFurnitureLocked(plan, 'sofa', true)
    expect(() => moveFurniture(plan, 'sofa', { x: 0, y: 0 })).toThrow(InvalidStateError)
    expect(attachModel(plan, 'sofa', 'https://cdn.example/sofa.glb').furniture[0].modelUrl).toBe(
      'https://cdn.example/sofa.glb',
    )
  })

  it('normalises rotation to 0–359°', () => {
    const plan = addFurniture(roomWithDoor(), item('sofa', { at: { x: 200, y: 150 } }))
    expect(rotateFurniture(plan, 'sofa', -90).furniture[0].rotationDeg).toBe(270)
  })

  it('throws NotFoundError for unknown ids and rejects duplicate ids', () => {
    const plan = addFurniture(roomWithDoor(), item('sofa', { at: { x: 200, y: 150 } }))
    expect(() => moveFurniture(plan, 'nope', { x: 0, y: 0 })).toThrow(NotFoundError)
    expect(() => addFurniture(plan, item('sofa', { at: { x: 0, y: 0 } }))).toThrow(/already used/)
  })

  it('validates a whole plan received from outside', () => {
    const plan = roomWithDoor()
    expect(assertValidPlan(plan)).toEqual(plan)
    const broken = { ...plan, openings: [{ ...plan.openings[0], wallId: 'missing' }] }
    expect(() => assertValidPlan(broken)).toThrow(NotFoundError)
  })
})

describe('wall colour', () => {
  it('keeps a hex paint colour and refuses anything else', () => {
    const plan = roomWithDoor()
    const wall = plan.walls[0]
    expect(updateWall(plan, { ...wall, color: '#b9c8b4' }).walls[0].color).toBe('#b9c8b4')
    expect(() => updateWall(plan, { ...wall, color: 'red' })).toThrow(ValidationError)
    expect(() => updateWall(plan, { ...wall, color: '#fff' })).toThrow(ValidationError)
  })

  it('survives plan validation, so it is saved', () => {
    const plan = roomWithDoor()
    const painted = updateWall(plan, { ...plan.walls[0], color: '#c98b6b' })
    expect(assertValidPlan(painted).walls[0].color).toBe('#c98b6b')
  })
})
