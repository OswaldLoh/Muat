import { describe, expect, it } from 'vitest'
import { item } from '@/test/fixtures'
import { checkFit } from '../fit-check/fit-check'
import { addFurniture, assertValidPlan, emptyPlan, removeWall } from './plan-operations'
import { addRoomToHouse, moveRoom, removeRoom, renameRoom, resizeRoom, roomInterior, roomOuterBounds, roomSize, snapRoomDelta } from './rooms'

let n = 0
const ids = () => `id-${++n}`

const twoRooms = () => {
  const first = addRoomToHouse(emptyPlan(), { name: 'Living room', width: 420, depth: 340, height: 270, withDoor: true }, ids)
  const second = addRoomToHouse(first.plan, { name: 'Bedroom', width: 360, depth: 300, height: 270 }, ids)
  return { plan: second.plan, living: first.roomId, bedroom: second.roomId }
}

describe('house rooms', () => {
  it('places a new room to the right, outer wall against outer wall', () => {
    const { plan, living, bedroom } = twoRooms()
    const a = roomOuterBounds(plan, plan.rooms!.find(r => r.id === living)!)
    const b = roomOuterBounds(plan, plan.rooms!.find(r => r.id === bedroom)!)
    expect(b.min.x).toBeCloseTo(a.max.x)
    expect(b.min.y).toBeCloseTo(a.min.y)
    expect(roomInterior(plan, plan.rooms!.find(r => r.id === bedroom)!)).toEqual({ min: { x: 440, y: 0 }, max: { x: 800, y: 300 } })
    expect(checkFit(plan).status).toBe('fits')
  })

  it('moves a room with its doors and the furniture inside it', () => {
    const { plan: base, living } = twoRooms()
    const plan = addFurniture(base, item('sofa', { at: { x: 200, y: 200 } }))
    const moved = moveRoom(plan, living, { x: 0, y: 500 })
    expect(roomInterior(moved, moved.rooms!.find(r => r.id === living)!).min).toEqual({ x: 0, y: 500 })
    expect(moved.furniture[0].position).toEqual({ x: 200, y: 700 })
    expect(moved.openings).toEqual(plan.openings)
  })

  it('snaps a dragged room flush against a neighbour', () => {
    const { plan, bedroom } = twoRooms()
    // Nudged 8 cm right and 12 cm down: it snaps back flush with, and aligned to, the living room.
    const delta = snapRoomDelta(plan, bedroom, { x: 8, y: 12 })
    expect(delta).toEqual({ x: 0, y: 0 })
  })

  it('renames and removes rooms, keeping the plan valid', () => {
    const { plan, living, bedroom } = twoRooms()
    expect(renameRoom(plan, bedroom, 'Bilik tidur utama').rooms!.find(r => r.id === bedroom)!.name).toBe('Bilik tidur utama')
    const removed = removeRoom(plan, living)
    expect(removed.rooms!.map(r => r.id)).toEqual([bedroom])
    expect(removed.walls).toHaveLength(4)
    expect(removed.openings).toHaveLength(0)
    expect(assertValidPlan(removed).rooms).toHaveLength(1)
  })

  it('drops a room record when its last wall is deleted', () => {
    const { plan, bedroom } = twoRooms()
    const room = plan.rooms!.find(r => r.id === bedroom)!
    const left = room.wallIds.reduce((p, id) => removeWall(p, id), plan)
    expect(left.rooms!.some(r => r.id === bedroom)).toBe(false)
  })
})

describe('resizeRoom', () => {
  const single = () => addRoomToHouse(emptyPlan(), { name: 'Living room', width: 420, depth: 340, height: 270, withDoor: true }, ids)

  it('keeps the top-left inside corner and moves the right and bottom walls', () => {
    const { plan, roomId } = single()
    const next = resizeRoom(plan, roomId, { width: 500, depth: 300, height: 250 })
    const room = next.rooms!.find(r => r.id === roomId)!
    expect(roomInterior(next, room)).toEqual({ min: { x: 0, y: 0 }, max: { x: 500, y: 300 } })
    expect(roomSize(next, room)).toEqual({ width: 500, depth: 300, height: 250 })
    expect(() => assertValidPlan(next)).not.toThrow()
  })

  it('keeps doors where they were on the floor', () => {
    const { plan, roomId } = single()
    const door = plan.openings[0]
    expect(resizeRoom(plan, roomId, { width: 600 }).openings[0].offset).toBe(door.offset)
  })

  it('refuses sizes below the minimum and a door that would not fit', () => {
    const { plan, roomId } = single()
    expect(() => resizeRoom(plan, roomId, { width: 90 })).toThrow()
    expect(() => resizeRoom(plan, roomId, { height: 150 })).toThrow()
    const wide = { ...plan, openings: plan.openings.map(o => ({ ...o, offset: 300 })) }
    expect(() => resizeRoom(wide, roomId, { width: 320 })).toThrow()
  })
})
