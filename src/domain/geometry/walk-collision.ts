import { distancePointToPolygon, type Polygon } from './polygon'
import type { Vec2 } from '../shared/vec2'
import type { Plan } from '../plan/plan'
import { furnitureFootprint, solidWallPolygons } from '../plan/plan-geometry'

/** Everything a walking person bumps into: solid walls and furniture below eye height. */
export function walkObstacles(plan: Plan, eyeHeightCm: number): Polygon[] {
  return [
    ...solidWallPolygons(plan),
    ...plan.furniture.filter(f => f.elevation < eyeHeightCm).map(furnitureFootprint),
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
