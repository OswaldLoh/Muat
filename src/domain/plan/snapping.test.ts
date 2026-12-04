import { describe, expect, it } from 'vitest'
import { item, roomWithDoor } from '@/test/fixtures'
import { checkFit } from '../fit-check/fit-check'
import { dimensions } from '../shared/dimensions'
import { addFurniture } from './plan-operations'
import { rectangularRoom } from './room-templates'
import { findFreeSpot, snapAngle, snapToWalls, wallClearances } from './snapping'

let n = 0
const ids = () => `id-${++n}`

describe('rectangularRoom', () => {
  it('makes the interior exactly width × depth', () => {
    const plan = rectangularRoom({ width: 420, depth: 340, height: 270 }, ids)
    expect(plan.walls).toHaveLength(4)
    const sofa = item('sofa', { at: { x: 200, y: 49 }, dims: dimensions(200, 88, 82) })
    // Back of the sofa (y = 5) is 5 cm from the inside face at y = 0.
    expect(wallClearances(plan, sofa)[0].gap).toBeCloseTo(5)
  })

  it('adds a door that swings into the room and passes fit check on an empty plan', () => {
    const plan = rectangularRoom({ width: 420, depth: 340, height: 270, withDoor: true }, ids)
    expect(plan.openings).toHaveLength(1)
    expect(checkFit(plan).status).toBe('fits')
    const blocking = addFurniture(plan, item('chair', { at: { x: 75, y: 40 } }))
    expect(checkFit(blocking).issues.map(i => i.rule)).toContain('door-swing')
  })

  it('rejects rooms that are too small', () => {
    expect(() => rectangularRoom({ width: 50, depth: 300, height: 270 }, ids)).toThrow()
  })
})

describe('snapToWalls', () => {
  it('pulls an item near a wall flush against it', () => {
    const plan = roomWithDoor()
    // Room inner faces: x 5..395, y 5..295. Item 50 × 50 centred at (200, 290) pokes 20 cm past the bottom face.
    const near = item('box', { at: { x: 200, y: 262 } })
    expect(snapToWalls(plan, near)).toEqual({ x: 200, y: 270 })
  })

  it('snaps into a corner', () => {
    const plan = roomWithDoor()
    const p = snapToWalls(plan, item('box', { at: { x: 38, y: 262 } }))
    expect(p.x).toBeCloseTo(30)
    expect(p.y).toBeCloseTo(270)
  })

  it('leaves items far from walls alone', () => {
    expect(snapToWalls(roomWithDoor(), item('box', { at: { x: 200, y: 150 } }))).toEqual({ x: 200, y: 150 })
  })
})

describe('snapAngle', () => {
  it('rounds to 15° steps within 0–360', () => {
    expect(snapAngle(7)).toBe(0)
    expect(snapAngle(8)).toBe(15)
    expect(snapAngle(-10)).toBe(345)
  })
})

describe('findFreeSpot', () => {
  it('uses the room centre when free and avoids existing items', () => {
    const plan = roomWithDoor()
    expect(findFreeSpot(plan, dimensions(50, 50, 50))).toEqual({ x: 200, y: 150 })
    const taken = addFurniture(plan, item('table', { at: { x: 200, y: 150 }, dims: dimensions(100, 100, 75) }))
    const spot = findFreeSpot(taken, dimensions(50, 50, 50))
    expect(checkFit(addFurniture(taken, item('new', { at: spot }))).issues.filter(i => i.rule === 'overlap')).toHaveLength(0)
  })
})
