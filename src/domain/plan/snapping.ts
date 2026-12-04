import { polygonsOverlap } from '../geometry/polygon'
import type { Dimensions } from '../shared/dimensions'
import { type Vec2, add, dot, perpLeft, scale, sub } from '../shared/vec2'
import type { Furniture, Plan, Wall } from './plan'
import { furnitureFootprint, solidWallPolygons, wallDirection, wallLength } from './plan-geometry'

/** Gap between an item and the face of one wall, measured along the wall's normal. */
export type WallClearance = Readonly<{
  wallId: string
  /** cm from the item's nearest corner to the wall face; negative when it pokes into the wall. */
  gap: number
  /** Nearest corner of the item. */
  from: Vec2
  /** Matching point on the wall face. */
  to: Vec2
  /** Unit normal of the wall pointing towards the item. */
  normal: Vec2
}>

function clearanceTo(wall: Wall, item: Furniture): WallClearance | null {
  const u = wallDirection(wall)
  const n = perpLeft(u)
  const len = wallLength(wall)
  const corners = furnitureFootprint(item)
  const along = corners.map(c => dot(sub(c, wall.a), u))
  if (Math.max(...along) <= 0 || Math.min(...along) >= len) return null
  const side = Math.sign(dot(sub(item.position, wall.a), n))
  if (side === 0) return null
  const normal = scale(n, side)
  let best = 0
  let bestDistance = Infinity
  corners.forEach((c, i) => {
    const d = dot(sub(c, wall.a), normal)
    if (d < bestDistance) {
      bestDistance = d
      best = i
    }
  })
  const gap = bestDistance - wall.thickness / 2
  const from = corners[best]
  return { wallId: wall.id, gap, from, to: sub(from, scale(normal, gap)), normal }
}

/** Clearances to every wall the item faces, nearest first. */
export function wallClearances(plan: Plan, item: Furniture): WallClearance[] {
  return plan.walls
    .map(w => clearanceTo(w, item))
    .filter((c): c is WallClearance => c !== null)
    .sort((a, b) => a.gap - b.gap)
}

/**
 * Pulls an item flush against walls whose face is within `thresholdCm`, so a sofa dragged close
 * to a wall sits exactly against it. Snaps to at most two non-parallel walls (a corner).
 */
export function snapToWalls(plan: Plan, item: Furniture, thresholdCm = 15): Vec2 {
  let current = item
  let firstNormal: Vec2 | null = null
  for (let pass = 0; pass < 2; pass++) {
    const candidate = wallClearances(plan, current).find(
      c => Math.abs(c.gap) > 0.01 && Math.abs(c.gap) < thresholdCm && (!firstNormal || Math.abs(dot(c.normal, firstNormal)) < 0.9),
    )
    if (!candidate) break
    current = { ...current, position: sub(current.position, scale(candidate.normal, candidate.gap)) }
    firstNormal = candidate.normal
  }
  return current.position
}

/** Rounds an angle to the nearest `step` degrees, in [0, 360). */
export function snapAngle(degrees: number, step = 15): number {
  const snapped = Math.round(degrees / step) * step
  return ((snapped % 360) + 360) % 360
}

/** Axis-aligned bounds of all walls, or null for a plan without walls. */
export function planBounds(plan: Plan): { min: Vec2; max: Vec2 } | null {
  if (plan.walls.length === 0) return null
  const xs = plan.walls.flatMap(w => [w.a.x, w.b.x])
  const ys = plan.walls.flatMap(w => [w.a.y, w.b.y])
  return { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) } }
}

/**
 * A spot for a new item that does not overlap walls or other items: the room centre if free,
 * otherwise the nearest free point on a 10 cm grid. Falls back to the centre when the room is full.
 */
export function findFreeSpot(plan: Plan, dims: Dimensions): Vec2 {
  const bounds = planBounds(plan)
  const centre = bounds
    ? { x: (bounds.min.x + bounds.max.x) / 2, y: (bounds.min.y + bounds.max.y) / 2 }
    : { x: 0, y: 0 }
  if (!bounds) return centre
  const obstacles = [...solidWallPolygons(plan), ...plan.furniture.map(furnitureFootprint)]
  const probe = (position: Vec2): Furniture => ({
    id: '__probe__',
    name: '',
    dims,
    position,
    rotationDeg: 0,
    elevation: 0,
    locked: false,
    modelUrl: null,
    generationJobId: null,
    sourceImageUrl: null,
    priceRM: null,
    sellerUrl: null,
  })
  const free = (p: Vec2) => {
    const footprint = furnitureFootprint(probe(p))
    const inside = footprint.every(
      c => c.x > bounds.min.x && c.x < bounds.max.x && c.y > bounds.min.y && c.y < bounds.max.y,
    )
    return inside && !obstacles.some(o => polygonsOverlap(footprint, o))
  }
  const step = 10
  const maxRing = Math.ceil(Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y) / step)
  for (let ring = 0; ring <= maxRing; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (const [dx, dy] of [
        [i, -ring],
        [i, ring],
        [-ring, i],
        [ring, i],
      ]) {
        const p = add(centre, { x: dx * step, y: dy * step })
        if (free(p)) return p
      }
    }
  }
  return centre
}
