import { type Dimensions, dimensions } from '../shared/dimensions'
import { InvalidStateError, NotFoundError, ValidationError } from '../shared/errors'
import type { Vec2 } from '../shared/vec2'
import type { Furniture, MountKind, Opening, Placement, Plan, Room, ScanReference, Wall } from './plan'
import { wallLength } from './plan-geometry'
import { defaultMountElevation, findWallSpot, isWallMounted, poseOnWall } from './wall-mount'

/**
 * Pure plan edits. Every function returns a new Plan and never mutates its input,
 * which is what makes undo/redo in the editor reliable.
 */

export const emptyPlan = (): Plan => ({ walls: [], openings: [], furniture: [], scan: null, rooms: [] })

const positive = (v: number) => Number.isFinite(v) && v > 0
const nonNegative = (v: number) => Number.isFinite(v) && v >= 0

function findWall(plan: Plan, id: string): Wall {
  const wall = plan.walls.find(w => w.id === id)
  if (!wall) throw new NotFoundError('That wall no longer exists')
  return wall
}

function findFurniture(plan: Plan, id: string): Furniture {
  const item = plan.furniture.find(f => f.id === id)
  if (!item) throw new NotFoundError('That item is no longer in this room')
  return item
}

function assertUniqueId(plan: Plan, id: string) {
  const ids = [...plan.walls, ...plan.openings, ...plan.furniture].map(e => e.id)
  if (ids.includes(id)) throw new ValidationError('This item is already used in this plan')
}

function validateWall(wall: Wall) {
  if (!positive(wall.thickness) || !positive(wall.height)) {
    throw new ValidationError('A wall needs a thickness and height above 0')
  }
  if (wallLength(wall) === 0) throw new ValidationError('A wall needs a length above 0')
  if (wall.color !== undefined && !/^#[0-9a-f]{6}$/i.test(wall.color)) throw new ValidationError('Wall colour must be a hex colour like #f3f4f1')
}

/** "door", "window" or "opening": messages name the kind, never an internal id. */
const openingNoun = (o: Opening) => (o.kind === 'door' ? 'door' : o.kind === 'window' ? 'window' : 'opening')
const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function validateOpening(plan: Plan, opening: Opening) {
  const wall = findWall(plan, opening.wallId)
  const noun = openingNoun(opening)
  const Noun = capitalised(noun)
  if (!positive(opening.width) || !positive(opening.height) || !nonNegative(opening.offset) || !nonNegative(opening.sill)) {
    throw new ValidationError(`${Noun} size and position must be above 0`)
  }
  if (opening.offset + opening.width > wallLength(wall)) {
    throw new ValidationError(`This ${noun} doesn't fit: it runs past the end of the wall`)
  }
  if (opening.sill + opening.height > wall.height) {
    throw new ValidationError(`This ${noun} is taller than the wall`)
  }
  if ((opening.kind === 'door') !== (opening.swing !== undefined)) {
    throw new ValidationError(opening.kind === 'door' ? 'A door needs a swing direction' : `A ${noun} can't have a door swing`)
  }
  if (opening.model && opening.kind === 'opening') {
    throw new ValidationError('Only doors and windows can have a 3D model')
  }
  const clash = plan.openings.find(
    o =>
      o.id !== opening.id &&
      o.wallId === opening.wallId &&
      o.offset < opening.offset + opening.width &&
      opening.offset < o.offset + o.width,
  )
  if (clash) throw new ValidationError(`This ${noun} overlaps a ${openingNoun(clash)} on the same wall. Move it along the wall or make it narrower.`)
}

function assertUnlocked(item: Furniture) {
  if (item.locked) throw new InvalidStateError(`"${item.name}" is locked. Unlock it to move or change it.`)
}

function replaceFurniture(plan: Plan, id: string, change: (f: Furniture) => Furniture): Plan {
  const item = findFurniture(plan, id)
  return { ...plan, furniture: plan.furniture.map(f => (f.id === id ? change(item) : f)) }
}

// ── Walls ──────────────────────────────────────────────────────────────

export function addWall(plan: Plan, wall: Wall): Plan {
  assertUniqueId(plan, wall.id)
  validateWall(wall)
  return { ...plan, walls: [...plan.walls, wall] }
}

export function updateWall(plan: Plan, wall: Wall): Plan {
  findWall(plan, wall.id)
  validateWall(wall)
  const next = { ...plan, walls: plan.walls.map(w => (w.id === wall.id ? wall : w)) }
  next.openings.filter(o => o.wallId === wall.id).forEach(o => validateOpening(next, o))
  return next
}

/** Removes a wall together with its doors and windows; a room left with no walls goes too. */
export function removeWall(plan: Plan, wallId: string): Plan {
  findWall(plan, wallId)
  return {
    ...plan,
    walls: plan.walls.filter(w => w.id !== wallId),
    openings: plan.openings.filter(o => o.wallId !== wallId),
    rooms: (plan.rooms ?? [])
      .map(r => ({ ...r, wallIds: r.wallIds.filter(id => id !== wallId) }))
      .filter(r => r.wallIds.length > 0),
  }
}

// ── Openings ───────────────────────────────────────────────────────────

export function addOpening(plan: Plan, opening: Opening): Plan {
  assertUniqueId(plan, opening.id)
  validateOpening(plan, opening)
  return { ...plan, openings: [...plan.openings, opening] }
}

export function updateOpening(plan: Plan, opening: Opening): Plan {
  if (!plan.openings.some(o => o.id === opening.id)) throw new NotFoundError(`That ${openingNoun(opening)} no longer exists`)
  validateOpening(plan, opening)
  return { ...plan, openings: plan.openings.map(o => (o.id === opening.id ? opening : o)) }
}

export function removeOpening(plan: Plan, openingId: string): Plan {
  if (!plan.openings.some(o => o.id === openingId)) throw new NotFoundError('That door, window or opening no longer exists')
  return { ...plan, openings: plan.openings.filter(o => o.id !== openingId) }
}

// ── Furniture ──────────────────────────────────────────────────────────

export function addFurniture(plan: Plan, item: Furniture): Plan {
  assertUniqueId(plan, item.id)
  dimensions(item.dims.w, item.dims.d, item.dims.h)
  if (!nonNegative(item.elevation)) throw new ValidationError(`"${item.name}" can't sit below the floor`)
  if (item.placement !== undefined && item.placement !== 'floor' && item.placement !== 'wall') {
    throw new ValidationError(`Furniture ${item.id} has an unknown placement`)
  }
  return { ...plan, furniture: [...plan.furniture, item] }
}

/** Floor items go where asked. Wall items hang on the wall nearest the point, flush and facing into the room. */
export function moveFurniture(plan: Plan, id: string, position: Vec2): Plan {
  return replaceFurniture(plan, id, f => {
    assertUnlocked(f)
    if (isWallMounted(f)) {
      const pose = poseOnWall(plan, f.dims, position)
      return pose ? { ...f, position: pose.position, rotationDeg: pose.rotationDeg } : f
    }
    return { ...f, position }
  })
}

export function rotateFurniture(plan: Plan, id: string, rotationDeg: number): Plan {
  return replaceFurniture(plan, id, f => {
    assertUnlocked(f)
    if (isWallMounted(f)) throw new ValidationError('Wall items always face into the room; move one to another wall to turn it')
    return { ...f, rotationDeg: ((rotationDeg % 360) + 360) % 360 }
  })
}

export function resizeFurniture(plan: Plan, id: string, dims: Dimensions): Plan {
  return replaceFurniture(plan, id, f => {
    assertUnlocked(f)
    const next = dimensions(dims.w, dims.d, dims.h)
    if (isWallMounted(f)) {
      // A new depth or width changes where the item's centre must be to stay flush.
      const pose = poseOnWall(plan, next, f.position)
      return pose ? { ...f, dims: next, position: pose.position, rotationDeg: pose.rotationDeg } : { ...f, dims: next }
    }
    return { ...f, dims: next }
  })
}

/**
 * Switches an item between standing on the floor and hanging on a wall. Hanging picks a free spot
 * on a wall at the kind's usual height; standing puts the base back on the floor.
 */
export function setFurniturePlacement(
  plan: Plan,
  id: string,
  placement: Placement,
  options: { kind?: MountKind; elevation?: number } = {},
): Plan {
  return replaceFurniture(plan, id, f => {
    assertUnlocked(f)
    if (placement === 'floor') return { ...f, placement: 'floor', mountKind: null, elevation: 0 }
    if (plan.walls.length === 0) throw new ValidationError('Add walls before hanging an item on one')
    const kind = options.kind ?? f.mountKind ?? 'other'
    const tallest = Math.max(...plan.walls.map(w => w.height))
    const elevation = options.elevation ?? defaultMountElevation(kind, f.dims.h, tallest)
    if (!nonNegative(elevation)) throw new ValidationError('Elevation cannot be negative')
    const others = { ...plan, furniture: plan.furniture.filter(o => o.id !== id) }
    const pose = findWallSpot(others, f.dims, elevation)
    if (!pose) throw new ValidationError('Add walls before hanging an item on one')
    return { ...f, placement: 'wall', mountKind: kind, elevation, position: pose.position, rotationDeg: pose.rotationDeg }
  })
}

export function setFurnitureElevation(plan: Plan, id: string, elevation: number): Plan {
  if (!nonNegative(elevation)) throw new ValidationError('Elevation cannot be negative')
  return replaceFurniture(plan, id, f => {
    assertUnlocked(f)
    return { ...f, elevation }
  })
}

export function setFurnitureLocked(plan: Plan, id: string, locked: boolean): Plan {
  return replaceFurniture(plan, id, f => ({ ...f, locked }))
}

/** Swaps a true-size placeholder for its finished 3D model. */
export function attachModel(plan: Plan, id: string, modelUrl: string): Plan {
  return replaceFurniture(plan, id, f => ({ ...f, modelUrl }))
}

export function removeFurniture(plan: Plan, id: string): Plan {
  findFurniture(plan, id)
  return { ...plan, furniture: plan.furniture.filter(f => f.id !== id) }
}

// ── Scan reference ─────────────────────────────────────────────────────

export function setScanReference(plan: Plan, scan: ScanReference): Plan {
  if (!positive(scan.unitsPerCm)) throw new ValidationError('Scan scale must be positive')
  return { ...plan, scan }
}

// ── Whole-plan validation (used when a plan arrives from outside, e.g. on save) ──

export function assertValidPlan(plan: Plan): Plan {
  let rebuilt = emptyPlan()
  for (const w of plan.walls) rebuilt = addWall(rebuilt, w)
  for (const o of plan.openings) rebuilt = addOpening(rebuilt, o)
  for (const f of plan.furniture) rebuilt = addFurniture(rebuilt, f)
  if (plan.scan) rebuilt = setScanReference(rebuilt, plan.scan)
  for (const r of plan.rooms ?? []) rebuilt = addRoomRecord(rebuilt, r)
  return rebuilt
}

// ── Rooms ──────────────────────────────────────────────────────────────

/** Registers a room over walls already in the plan. */
export function addRoomRecord(plan: Plan, room: Room): Plan {
  assertUniqueId(plan, room.id)
  if ((plan.rooms ?? []).some(r => r.id === room.id)) throw new ValidationError('This room is already in the plan')
  if (room.name.trim().length === 0 || room.name.length > 80) throw new ValidationError('Room name must be 1–80 characters')
  room.wallIds.forEach(id => findWall(plan, id))
  if (room.wallIds.length === 0) throw new ValidationError('A room needs at least one wall')
  return { ...plan, rooms: [...(plan.rooms ?? []), room] }
}
