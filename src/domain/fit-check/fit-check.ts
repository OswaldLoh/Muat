import { centroid, polygonDistance, polygonsOverlap } from '../geometry/polygon'
import type { Vec2 } from '../shared/vec2'
import type { Furniture, Plan } from '../plan/plan'
import { isWallMounted } from '../plan/wall-mount'
import {
  doorSwingPolygon,
  wallDirection,
  furnitureFootprint,
  solidWallPolygons,
  verticalRange,
  verticallyOverlap,
} from '../plan/plan-geometry'

export type FitSeverity = 'fits' | 'tight' | 'doesnt-fit'

export type FitRule = 'overlap' | 'wall' | 'door-swing' | 'walkway' | 'doorway' | 'mount'

export type FitIssue = Readonly<{
  rule: FitRule
  severity: Exclude<FitSeverity, 'fits'>
  furnitureIds: readonly string[]
  message: string
  /** Where to point the camera when the user opens this issue. */
  location: Vec2
}>

export type FitReport = Readonly<{ status: FitSeverity; issues: readonly FitIssue[] }>

export type FitCheckOptions = Readonly<{
  /** Minimum comfortable gap between items, cm. */
  walkwayMinCm: number
  /** Gaps below this are treated as items deliberately placed together (bed + nightstand). */
  adjacentToleranceCm: number
}>

export const defaultFitCheckOptions: FitCheckOptions = { walkwayMinCm: 60, adjacentToleranceCm: 5 }

const round = (v: number) => Math.round(v)

function pairs<T>(items: readonly T[]): [T, T][] {
  return items.flatMap((a, i) => items.slice(i + 1).map(b => [a, b] as [T, T]))
}

function overlapIssues(plan: Plan): FitIssue[] {
  return pairs(plan.furniture)
    .filter(([a, b]) => verticallyOverlap(verticalRange(a), verticalRange(b)))
    .filter(([a, b]) => polygonsOverlap(furnitureFootprint(a), furnitureFootprint(b)))
    .map(([a, b]) => ({
      rule: 'overlap' as const,
      severity: 'doesnt-fit' as const,
      furnitureIds: [a.id, b.id],
      message: `${a.name} overlaps ${b.name}`,
      location: centroid([...furnitureFootprint(a), ...furnitureFootprint(b)]),
    }))
}

function wallIssues(plan: Plan): FitIssue[] {
  const walls = solidWallPolygons(plan)
  return plan.furniture
    .filter(f => walls.some(w => polygonsOverlap(furnitureFootprint(f), w)))
    .map(f => ({
      rule: 'wall' as const,
      severity: 'doesnt-fit' as const,
      furnitureIds: [f.id],
      message: `${f.name} goes through a wall`,
      location: f.position,
    }))
}

function doorSwingIssues(plan: Plan): FitIssue[] {
  return plan.openings
    .filter(o => o.kind === 'door')
    .flatMap(door => {
      const wall = plan.walls.find(w => w.id === door.wallId)
      if (!wall) throw new Error(`Door ${door.id} references missing wall ${door.wallId}`)
      const swing = doorSwingPolygon(door, wall)
      return plan.furniture
        .filter(f => f.elevation < door.height && polygonsOverlap(furnitureFootprint(f), swing))
        .map(f => ({
          rule: 'door-swing' as const,
          severity: 'doesnt-fit' as const,
          furnitureIds: [f.id],
          message: `${f.name} blocks the door swing`,
          location: centroid(swing),
        }))
    })
}

function walkwayIssues(plan: Plan, options: FitCheckOptions): FitIssue[] {
  const floorItems = plan.furniture.filter(f => f.elevation === 0 && !isWallMounted(f))
  return pairs(floorItems).flatMap(([a, b]) => {
    const gap = polygonDistance(furnitureFootprint(a), furnitureFootprint(b))
    if (gap < options.adjacentToleranceCm || gap >= options.walkwayMinCm) return []
    return [
      {
        rule: 'walkway' as const,
        severity: 'tight' as const,
        furnitureIds: [a.id, b.id],
        message: `Walkway between ${a.name} and ${b.name} is ${round(gap)} cm (recommended ${options.walkwayMinCm} cm)`,
        location: centroid([a.position, b.position]),
      },
    ]
  })
}

/** Wall items must not hang over a door, window or opening in the wall they are on. */
function mountIssues(plan: Plan): FitIssue[] {
  return plan.furniture.filter(isWallMounted).flatMap(f => {
    const footprint = furnitureFootprint(f)
    const range = verticalRange(f)
    return plan.openings.flatMap(o => {
      const wall = plan.walls.find(w => w.id === o.wallId)
      if (!wall || !verticallyOverlap(range, [o.sill, o.sill + o.height])) return []
      // The opening's footprint reaches a little past both wall faces, so an item flush to the face still touches it.
      const u = wallDirection(wall)
      const n = { x: -u.y, y: u.x }
      const reach = wall.thickness / 2 + 2
      const from = { x: wall.a.x + u.x * o.offset, y: wall.a.y + u.y * o.offset }
      const to = { x: from.x + u.x * o.width, y: from.y + u.y * o.width }
      const zone = [
        { x: from.x + n.x * reach, y: from.y + n.y * reach },
        { x: to.x + n.x * reach, y: to.y + n.y * reach },
        { x: to.x - n.x * reach, y: to.y - n.y * reach },
        { x: from.x - n.x * reach, y: from.y - n.y * reach },
      ]
      if (!polygonsOverlap(footprint, zone)) return []
      return [
        {
          rule: 'mount' as const,
          severity: o.kind === 'window' ? ('tight' as const) : ('doesnt-fit' as const),
          furnitureIds: [f.id],
          message: `${f.name} covers a ${o.kind === 'opening' ? 'wall opening' : o.kind}`,
          location: f.position,
        },
      ]
    })
  })
}

/**
 * Can the item be carried in through the widest passable doorway? It may be tipped on
 * its side, so its smallest dimension must pass the width and the middle one the height.
 */
function doorwayIssues(plan: Plan): FitIssue[] {
  const passages = plan.openings.filter(o => o.kind !== 'window')
  if (passages.length === 0) return []
  const widest = passages.reduce((best, o) => (o.width > best.width ? o : best))
  const tallest = Math.max(...passages.map(o => o.height))
  return plan.furniture.flatMap((f: Furniture) => {
    const [smallest, middle] = [f.dims.w, f.dims.d, f.dims.h].sort((x, y) => x - y)
    if (smallest <= widest.width && middle <= tallest) return []
    return [
      {
        rule: 'doorway' as const,
        severity: 'doesnt-fit' as const,
        furnitureIds: [f.id],
        message: `Doorway is ${round(widest.width)} cm — ${f.name} needs ${round(smallest)} cm to get through`,
        location: f.position,
      },
    ]
  })
}

export function checkFit(plan: Plan, options: FitCheckOptions = defaultFitCheckOptions): FitReport {
  const issues = [
    ...wallIssues(plan),
    ...overlapIssues(plan),
    ...doorSwingIssues(plan),
    ...mountIssues(plan),
    ...doorwayIssues(plan),
    ...walkwayIssues(plan, options),
  ]
  const status: FitSeverity = issues.some(i => i.severity === 'doesnt-fit')
    ? 'doesnt-fit'
    : issues.length > 0
      ? 'tight'
      : 'fits'
  return { status, issues }
}
