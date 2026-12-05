import { distancePointToPolygon, type Polygon } from './polygon'
import { add, distance, dot, scale, sub, type Vec2 } from '../shared/vec2'
import type { Opening, Plan } from '../plan/plan'
import { furnitureFootprint, solidWallPolygons, wallDirection, wallPiecePolygon } from '../plan/plan-geometry'

/** The doorway a door fills when it is shut. */
export function doorPolygon(plan: Plan, door: Opening): Polygon | null {
  const wall = plan.walls.find(w => w.id === door.wallId)
  return wall ? wallPiecePolygon(wall, door.offset, door.offset + door.width) : null
}

/**
 * Everything a walking person bumps into: solid walls, furniture below eye height, and the doors
 * in `closedDoorIds` (shut doors block their doorway; open doors and plain openings do not).
 */
export function walkObstacles(plan: Plan, eyeHeightCm: number, closedDoorIds: ReadonlySet<string> = new Set()): Polygon[] {
  const doors = plan.openings.filter(o => o.kind === 'door' && closedDoorIds.has(o.id))
  return [
    ...solidWallPolygons(plan),
    ...plan.furniture.filter(f => f.elevation < eyeHeightCm).map(furnitureFootprint),
    ...doors.flatMap(d => {
      const polygon = doorPolygon(plan, d)
      return polygon ? [polygon] : []
    }),
  ]
}

const collides = (p: Vec2, radius: number, obstacles: readonly Polygon[]) =>
  obstacles.some(o => distancePointToPolygon(p, o) < radius)

/**
 * Moves a walker (a circle of `radius` cm) from `from` towards `to`. When the straight move is
 * blocked it slides along one axis, so walking diagonally into a wall glides along it.
 */
export function resolveWalkMove(
  from: Vec2,
  to: Vec2,
  radius: number,
  obstacles: readonly Polygon[],
): Vec2 {
  const candidates: Vec2[] = [to, { x: to.x, y: from.y }, { x: from.x, y: to.y }]
  return candidates.find(c => !collides(c, radius, obstacles)) ?? from
}

/** Centre of a door's doorway on the plan. */
export function doorCentre(plan: Plan, door: Opening): Vec2 | null {
  const wall = plan.walls.find(w => w.id === door.wallId)
  return wall ? add(wall.a, scale(wallDirection(wall), door.offset + door.width / 2)) : null
}

/**
 * The door a walker at `position`, looking along `facing` (a unit vector on the plan), can reach:
 * the nearest door within `reach` cm that is not behind them. Null when there is none.
 */
export function reachableDoor(plan: Plan, position: Vec2, facing: Vec2, reach: number): Opening | null {
  let best: { door: Opening; score: number } | null = null
  for (const door of plan.openings) {
    if (door.kind !== 'door') continue
    const centre = doorCentre(plan, door)
    if (!centre) continue
    const d = distance(position, centre)
    if (d > reach) continue
    // Standing in the doorway counts as facing it; otherwise it must be roughly ahead.
    const ahead = d < 1 ? 1 : dot(scale(sub(centre, position), 1 / d), facing)
    if (d > 60 && ahead < 0.2) continue
    const score = d - ahead * 40
    if (!best || score < best.score) best = { door, score }
  }
  return best?.door ?? null
}

/** True when a walker of `radius` stands in the doorway, so shutting the door would trap them. */
export function isInDoorway(plan: Plan, door: Opening, position: Vec2, radius: number): boolean {
  const polygon = doorPolygon(plan, door)
  return polygon !== null && distancePointToPolygon(position, polygon) < radius
}
