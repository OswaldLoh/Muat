import { describe, expect, it } from 'vitest'
import type { Opening, Plan } from './plan'
import { wallLength } from './plan-geometry'
import { addOpening, assertValidPlan, emptyPlan, removeWall } from './plan-operations'
import { addRoomToHouse, moveRoom, roomOuterBounds } from './rooms'
import { addOpeningThroughWall, removeOpeningThroughWall, updateOpeningThroughWall } from './shared-walls'

let n = 0
const ids = () => `id-${++n}`

/** Two rooms snapped side by side: the living room's right wall is back to back with the bedroom's left wall. */
function twoRooms() {
  const first = addRoomToHouse(emptyPlan(), { name: 'Living room', width: 420, depth: 340, height: 270 }, ids)
  const second = addRoomToHouse(first.plan, { name: 'Bedroom', width: 360, depth: 300, height: 270 }, ids)
  const plan = second.plan
  const living = plan.rooms!.find(r => r.id === first.roomId)!
  const bedroom = plan.rooms!.find(r => r.id === second.roomId)!
  const edge = roomOuterBounds(plan, living).max.x
  const vertical = (id: string) => {
    const w = plan.walls.find(x => x.id === id)!
    return w.a.x === w.b.x
  }
  // The living room's right wall, and the bedroom's left wall, both on the shared edge.
  const livingRight = plan.walls.find(w => living.wallIds.includes(w.id) && vertical(w.id) && Math.abs(w.a.x + w.thickness / 2 - edge) < 0.01)!
  const bedroomLeft = plan.walls.find(w => bedroom.wallIds.includes(w.id) && vertical(w.id) && Math.abs(w.a.x - w.thickness / 2 - edge) < 0.01)!
  return { plan, livingRoom: first.roomId, livingRight, bedroomLeft }
}

const door = (wallId: string, offset: number): Opening => ({
  id: 'door-1',
  wallId,
  kind: 'door',
  offset,
  width: 80,
  height: 210,
  sill: 0,
  swing: { side: 'in', hinge: 'start' },
})

const twinOf = (plan: Plan, id: string) => plan.openings.find(o => o.linkedId === id)

describe('doors through two walls that sit back to back', () => {
  it('cuts a matching opening in the wall behind, at the same place on the floor', () => {
    const { plan, livingRight, bedroomLeft } = twoRooms()
    const next = addOpeningThroughWall(plan, door(livingRight.id, 100), ids)
    const twin = twinOf(next, 'door-1')!
    expect(twin).toMatchObject({ wallId: bedroomLeft.id, kind: 'opening', width: 80, height: 210, sill: 0 })
    expect(next.openings.find(o => o.id === 'door-1')!.linkedId).toBe(twin.id)
    // Same span along the shared edge (y), whichever way each wall was drawn.
    const spanY = (o: Opening) => {
      const w = next.walls.find(x => x.id === o.wallId)!
      const dy = (w.b.y - w.a.y) / wallLength(w)
      return [w.a.y + dy * o.offset, w.a.y + dy * (o.offset + o.width)].sort((a, b) => a - b)
    }
    expect(spanY(twin)[0]).toBeCloseTo(spanY(next.openings.find(o => o.id === 'door-1')!)[0])
    expect(spanY(twin)[1]).toBeCloseTo(spanY(next.openings.find(o => o.id === 'door-1')!)[1])
    expect(() => assertValidPlan(next)).not.toThrow()
  })

  it('leaves a door on an outside wall alone', () => {
    const { plan, livingRight } = twoRooms()
    const outside = plan.walls.find(w => w.id !== livingRight.id && w.a.y === w.b.y)!
    const next = addOpeningThroughWall(plan, { ...door(outside.id, 50) }, ids)
    expect(next.openings).toHaveLength(1)
    expect(next.openings[0].linkedId).toBeUndefined()
  })

  it('moves, resizes and removes the pair together', () => {
    const { plan, livingRight } = twoRooms()
    const placed = addOpeningThroughWall(plan, door(livingRight.id, 100), ids)
    const d = placed.openings.find(o => o.id === 'door-1')!
    const moved = updateOpeningThroughWall(placed, { ...d, offset: 150, width: 90 })
    const twinBefore = twinOf(placed, 'door-1')!
    const twinAfter = twinOf(moved, 'door-1')!
    expect(twinAfter.width).toBe(90)
    expect(twinAfter.offset).not.toBe(twinBefore.offset)
    const removed = removeOpeningThroughWall(moved, 'door-1')
    expect(removed.openings).toHaveLength(0)
  })

  it('drops the partner when the rooms are pulled apart and the door is edited', () => {
    const { plan, livingRight, livingRoom } = twoRooms()
    const placed = addOpeningThroughWall(plan, door(livingRight.id, 100), ids)
    const apart = moveRoom(placed, livingRoom, { x: -200, y: 0 })
    const d = apart.openings.find(o => o.id === 'door-1')!
    const edited = updateOpeningThroughWall(apart, { ...d, offset: 120 })
    expect(edited.openings).toHaveLength(1)
    expect(edited.openings[0].linkedId).toBeUndefined()
  })

  it('adds only the door when the spot behind is already taken', () => {
    const { plan, livingRight, bedroomLeft } = twoRooms()
    const len = wallLength(bedroomLeft)
    // A window filling the bedroom wall: nothing fits behind the door.
    const blocked = addOpening(plan, { id: 'w', wallId: bedroomLeft.id, kind: 'window', offset: 0, width: len, height: 100, sill: 90 })
    const next = addOpeningThroughWall(blocked, door(livingRight.id, 100), ids)
    expect(next.openings.map(o => o.id).sort()).toEqual(['door-1', 'w'])
    expect(next.openings.find(o => o.id === 'door-1')!.linkedId).toBeUndefined()
  })

  it('removing one wall keeps the opening in the other, unlinked', () => {
    const { plan, livingRight } = twoRooms()
    const placed = addOpeningThroughWall(plan, door(livingRight.id, 100), ids)
    const next = removeWall(placed, livingRight.id)
    expect(next.openings).toHaveLength(1)
    expect(next.openings[0].linkedId).toBeUndefined()
  })
})
