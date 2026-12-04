import { type Vec2, add, distance, normalize, perpLeft, rotate, scale, sub } from '../shared/vec2'
import type { Polygon } from '../geometry/polygon'
import type { Furniture, Opening, Plan, Wall } from './plan'

export const wallLength = (wall: Wall) => distance(wall.a, wall.b)
export const wallDirection = (wall: Wall) => normalize(sub(wall.b, wall.a))

/** Rectangle covering a stretch of wall from `from` to `to` cm along it, at full thickness. */
export function wallPiecePolygon(wall: Wall, from: number, to: number): Polygon {
  const u = wallDirection(wall)
  const n = scale(perpLeft(u), wall.thickness / 2)
  const p = add(wall.a, scale(u, from))
  const q = add(wall.a, scale(u, to))
  return [add(p, n), add(q, n), sub(q, n), sub(p, n)]
}

export const wallPolygon = (wall: Wall) => wallPiecePolygon(wall, 0, wallLength(wall))

/** Footprint of an item on the plan, rotated around its centre. */
export function furnitureFootprint(f: Furniture): Polygon {
  const hw = f.dims.w / 2
  const hd = f.dims.d / 2
  const corners: Vec2[] = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ]
  return corners.map(c => add(f.position, rotate(c, f.rotationDeg)))
}

/**
 * Area a door sweeps on the floor. The quarter circle is approximated by the square that
 * contains it, so the check errs on the side of keeping the swing clear.
 */
export function doorSwingPolygon(door: Opening, wall: Wall): Polygon {
  if (door.kind !== 'door' || !door.swing) {
    throw new Error(`Opening ${door.id} is not a door with a swing`)
  }
  const u = wallDirection(wall)
  const sideSign = door.swing.side === 'in' ? 1 : -1
  const n = scale(perpLeft(u), sideSign)
  const faceOffset = scale(n, wall.thickness / 2)
  const start = add(add(wall.a, scale(u, door.offset)), faceOffset)
  const end = add(start, scale(u, door.width))
  return [start, end, add(end, scale(n, door.width)), add(start, scale(n, door.width))]
}

/** Vertical extent [bottom, top] of an item, used to ignore items stacked above one another. */
export const verticalRange = (f: Furniture): [number, number] => [f.elevation, f.elevation + f.dims.h]

export function verticallyOverlap(a: [number, number], b: [number, number]): boolean {
  return Math.min(a[1], b[1]) > Math.max(a[0], b[0])
}

/**
 * Solid wall pieces a person cannot pass through: whole walls minus door and open
 * passages. Windows stay solid.
 */
export function solidWallPolygons(plan: Plan): Polygon[] {
  return plan.walls.flatMap(wall => {
    const gaps = plan.openings
      .filter(o => o.wallId === wall.id && o.kind !== 'window')
      .map(o => [o.offset, o.offset + o.width] as const)
      .sort((x, y) => x[0] - y[0])
    const pieces: Polygon[] = []
    let cursor = 0
    for (const [from, to] of gaps) {
      if (from > cursor) pieces.push(wallPiecePolygon(wall, cursor, from))
      cursor = to
    }
    const len = wallLength(wall)
    if (cursor < len) pieces.push(wallPiecePolygon(wall, cursor, len))
    return pieces
  })
}
