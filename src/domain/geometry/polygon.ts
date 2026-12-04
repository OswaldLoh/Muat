import { type Vec2, dot, distance, sub, perpLeft, length } from '../shared/vec2'

/** Convex polygon as an ordered list of vertices. Two vertices describe a line segment. */
export type Polygon = readonly Vec2[]

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a)
  const lenSq = dot(ab, ab)
  if (lenSq === 0) return a
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / lenSq))
  return { x: a.x + ab.x * t, y: a.y + ab.y * t }
}

export const distancePointToSegment = (p: Vec2, a: Vec2, b: Vec2) =>
  distance(p, closestPointOnSegment(p, a, b))

function edges(poly: Polygon): [Vec2, Vec2][] {
  if (poly.length === 2) return [[poly[0], poly[1]]]
  return poly.map((v, i) => [v, poly[(i + 1) % poly.length]] as [Vec2, Vec2])
}

function project(poly: Polygon, axis: Vec2): [number, number] {
  let min = Infinity
  let max = -Infinity
  for (const v of poly) {
    const p = dot(v, axis)
    min = Math.min(min, p)
    max = Math.max(max, p)
  }
  return [min, max]
}

/**
 * Separating-axis test. Polygons count as overlapping only when they share more than
 * `tolerance` cm along every axis, so items placed flush against each other do not collide.
 */
export function polygonsOverlap(a: Polygon, b: Polygon, tolerance = 0.5): boolean {
  for (const [p, q] of [...edges(a), ...edges(b)]) {
    const edge = sub(q, p)
    const len = length(edge)
    if (len === 0) continue
    const axis = { x: perpLeft(edge).x / len, y: perpLeft(edge).y / len }
    const [aMin, aMax] = project(a, axis)
    const [bMin, bMax] = project(b, axis)
    if (Math.min(aMax, bMax) - Math.max(aMin, bMin) <= tolerance) return false
  }
  return true
}

/** Point inside a convex polygon (≥ 3 vertices, either winding). */
export function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  if (poly.length < 3) return false
  let sign = 0
  for (const [a, b] of edges(poly)) {
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
    if (cross === 0) continue
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

export function distancePointToPolygon(p: Vec2, poly: Polygon): number {
  if (pointInPolygon(p, poly)) return 0
  return Math.min(...edges(poly).map(([a, b]) => distancePointToSegment(p, a, b)))
}

/** Shortest gap between two convex polygons in cm; 0 when they overlap. */
export function polygonDistance(a: Polygon, b: Polygon): number {
  if (polygonsOverlap(a, b, 0)) return 0
  const fromA = a.map(v => Math.min(...edges(b).map(([p, q]) => distancePointToSegment(v, p, q))))
  const fromB = b.map(v => Math.min(...edges(a).map(([p, q]) => distancePointToSegment(v, p, q))))
  return Math.min(...fromA, ...fromB)
}

export function centroid(poly: Polygon): Vec2 {
  const sum = poly.reduce((acc, v) => ({ x: acc.x + v.x, y: acc.y + v.y }), { x: 0, y: 0 })
  return { x: sum.x / poly.length, y: sum.y / poly.length }
}
