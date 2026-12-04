import { describe, expect, it } from 'vitest'
import { addFurniture } from '../plan/plan-operations'
import { item, roomWithDoor } from '@/test/fixtures'
import { resolveWalkMove, walkObstacles } from './walk-collision'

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
})
