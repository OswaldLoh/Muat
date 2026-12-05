import { describe, expect, it } from 'vitest'
import { addFurniture } from '../plan/plan-operations'
import { item, roomWithDoor } from '@/test/fixtures'
import { isInDoorway, reachableDoor, resolveWalkMove, walkObstacles } from './walk-collision'

const radius = 20

describe('walk collision', () => {
  const obstacles = walkObstacles(roomWithDoor(), 160)

  it('walks freely in open space', () => {
    expect(resolveWalkMove({ x: 200, y: 150 }, { x: 210, y: 160 }, radius, obstacles)).toEqual({ x: 210, y: 160 })
  })

  it('slides along a wall instead of walking through it', () => {
    expect(resolveWalkMove({ x: 300, y: 30 }, { x: 310, y: 10 }, radius, obstacles)).toEqual({ x: 310, y: 30 })
  })

  it('passes through the doorway but not through solid wall beside it', () => {
    expect(resolveWalkMove({ x: 90, y: 10 }, { x: 90, y: -10 }, radius, obstacles)).toEqual({ x: 90, y: -10 })
    expect(resolveWalkMove({ x: 200, y: 30 }, { x: 200, y: -10 }, radius, obstacles)).toEqual({ x: 200, y: 30 })
  })

  it('collides with floor furniture but walks under high shelves', () => {
    const plan = [
      item('Sofa', { at: { x: 200, y: 150 } }),
      item('Shelf', { at: { x: 300, y: 150 }, elevation: 180 }),
    ].reduce(addFurniture, roomWithDoor())
    const withFurniture = walkObstacles(plan, 160)
    expect(resolveWalkMove({ x: 200, y: 100 }, { x: 200, y: 120 }, radius, withFurniture)).toEqual({ x: 200, y: 100 })
    expect(resolveWalkMove({ x: 300, y: 100 }, { x: 300, y: 150 }, radius, withFurniture)).toEqual({ x: 300, y: 150 })
  })

  it('blocks the doorway while the door is shut, and lets you through once it is open', () => {
    const plan = roomWithDoor()
    const shut = walkObstacles(plan, 160, new Set(['door']))
    expect(resolveWalkMove({ x: 90, y: 30 }, { x: 90, y: 10 }, radius, shut)).toEqual({ x: 90, y: 30 })
    expect(resolveWalkMove({ x: 90, y: 30 }, { x: 90, y: 10 }, radius, walkObstacles(plan, 160, new Set()))).toEqual({ x: 90, y: 10 })
  })

  it('finds the door in reach ahead of the walker, not one behind or far away', () => {
    const plan = roomWithDoor() // door centre at (90, 0) on the wall y = 0
    expect(reachableDoor(plan, { x: 90, y: 100 }, { x: 0, y: -1 }, 160)?.id).toBe('door')
    expect(reachableDoor(plan, { x: 90, y: 100 }, { x: 0, y: 1 }, 160)).toBeNull()
    expect(reachableDoor(plan, { x: 90, y: 250 }, { x: 0, y: -1 }, 160)).toBeNull()
  })

  it('knows when the walker stands in the doorway', () => {
    const plan = roomWithDoor()
    const door = plan.openings[0]
    expect(isInDoorway(plan, door, { x: 90, y: 0 }, radius)).toBe(true)
    expect(isInDoorway(plan, door, { x: 90, y: 60 }, radius)).toBe(false)
  })
})
