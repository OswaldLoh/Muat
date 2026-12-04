import { describe, expect, it } from 'vitest'
import { distancePointToPolygon, polygonDistance, polygonsOverlap, pointInPolygon } from './polygon'

const square = (x: number, y: number, size: number) => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
]

describe('polygon geometry', () => {
  it('detects overlap and ignores flush contact', () => {
    expect(polygonsOverlap(square(0, 0, 10), square(5, 5, 10))).toBe(true)
    expect(polygonsOverlap(square(0, 0, 10), square(10, 0, 10))).toBe(false)
  })

  it('measures the gap between separate polygons', () => {
    expect(polygonDistance(square(0, 0, 10), square(25, 0, 10))).toBeCloseTo(15)
    expect(polygonDistance(square(0, 0, 10), square(5, 5, 10))).toBe(0)
  })

  it('handles points inside and outside', () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square(0, 0, 10))).toBe(true)
    expect(distancePointToPolygon({ x: 15, y: 5 }, square(0, 0, 10))).toBeCloseTo(5)
  })
})
