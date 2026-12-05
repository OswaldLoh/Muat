import { add, dot, scale, sub } from '../shared/vec2'
import type { Opening, Plan, Wall } from './plan'
import { wallDirection, wallLength } from './plan-geometry'
import { addOpening, removeOpening, updateOpening } from './plan-operations'

/**
 * Rooms that touch (snapped outer wall to outer wall) have two walls back to back. A door put in
 * one of them would open onto the other, so it gets a linked plain opening cut through the wall
 * behind it. The pair point at each other through `linkedId`; moving, resizing or removing either
 * one keeps the other in step.
 */

/** How far, in cm, two walls may sit from flush and still count as back to back. */
const FLUSH_TOLERANCE = 2

/** The wall standing directly behind `wall`, face to face, with `opening`'s span fully on it. */
function wallBehind(plan: Plan, wall: Wall, opening: Opening): { wall: Wall; offset: number } | null {
  const dir = wallDirection(wall)
  const start = add(wall.a, scale(dir, opening.offset))
  const end = add(wall.a, scale(dir, opening.offset + opening.width))
  for (const other of plan.walls) {
    if (other.id === wall.id) continue
    const otherDir = wallDirection(other)
    // Parallel (either way round) …
    if (Math.abs(Math.abs(dot(dir, otherDir)) - 1) > 1e-3) continue
    // … and as far apart as their half thicknesses add up to: faces touching.
    const normal = { x: -otherDir.y, y: otherDir.x }
    const gap = Math.abs(dot(sub(start, other.a), normal))
    if (Math.abs(gap - (wall.thickness + other.thickness) / 2) > FLUSH_TOLERANCE) continue
    // The opening's span measured along the other wall must lie on it.
    const s = dot(sub(start, other.a), otherDir)
    const e = dot(sub(end, other.a), otherDir)
    const offset = Math.min(s, e)
    if (offset < -0.5 || Math.max(s, e) > wallLength(other) + 0.5) continue
    return { wall: other, offset: Math.round(Math.max(0, offset) * 10) / 10 }
  }
  return null
}

/** The partner's position and size, following `source` through the wall. Null if it can't follow. */
function follow(plan: Plan, source: Opening, partner: Opening): Opening | null {
  const wall = plan.walls.find(w => w.id === source.wallId)
  if (!wall) return null
  const behind = wallBehind(plan, wall, source)
  if (!behind || behind.wall.id !== partner.wallId) return null
  return { ...partner, offset: behind.offset, width: source.width, height: source.height, sill: source.sill }
}

const tryApply = (op: () => Plan): Plan | null => {
  try {
    return op()
  } catch {
    return null
  }
}

/**
 * Adds a door or opening, and when its wall is back to back with another room's wall, a linked
 * plain opening through that wall too. If the matching spot is taken (another door or window
 * there), only the door itself is added. Windows are added on their own.
 */
export function addOpeningThroughWall(plan: Plan, opening: Opening, newId: () => string): Plan {
  const withOpening = addOpening(plan, opening)
  if (opening.kind === 'window') return withOpening
  const wall = withOpening.walls.find(w => w.id === opening.wallId)!
  const behind = wallBehind(withOpening, wall, opening)
  if (!behind) return withOpening
  const twinId = newId()
  const twin: Opening = {
    id: twinId,
    wallId: behind.wall.id,
    kind: 'opening',
    offset: behind.offset,
    width: opening.width,
    height: opening.height,
    sill: opening.sill,
    linkedId: opening.id,
  }
  const linked = tryApply(() => addOpening(withOpening, twin))
  if (!linked) return withOpening
  return { ...linked, openings: linked.openings.map(o => (o.id === opening.id ? { ...o, linkedId: twinId } : o)) }
}

/**
 * Updates an opening and moves its linked partner with it. If the partner can no longer follow (the
 * rooms were pulled apart, or the spot behind is taken), the link is dropped and the partner removed.
 */
export function updateOpeningThroughWall(plan: Plan, opening: Opening): Plan {
  const next = updateOpening(plan, opening)
  const partner = opening.linkedId ? next.openings.find(o => o.id === opening.linkedId) : undefined
  if (!partner) return next
  const moved = follow(next, opening, partner)
  const synced = moved && tryApply(() => updateOpening(next, moved))
  if (synced) return synced
  const unlinked = removeOpening(next, partner.id)
  return { ...unlinked, openings: unlinked.openings.map(o => (o.id === opening.id ? { ...o, linkedId: undefined } : o)) }
}

/** Removes an opening together with its linked partner through the wall. */
export function removeOpeningThroughWall(plan: Plan, openingId: string): Plan {
  const opening = plan.openings.find(o => o.id === openingId)
  const next = removeOpening(plan, openingId)
  const partnerId = opening?.linkedId
  return partnerId && next.openings.some(o => o.id === partnerId) ? removeOpening(next, partnerId) : next
}
