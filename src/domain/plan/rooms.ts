import { NotFoundError, ValidationError } from '../shared/errors'
import { type Vec2, add, dot, rotate, sub } from '../shared/vec2'
import type { Plan, Room } from './plan'
import { addRectangularRoom, type RectangularRoomInput } from './room-templates'
import { addFurniture, addOpening, addRoomRecord, addWall, removeWall } from './plan-operations'
import { wallDirection, wallLength } from './plan-geometry'
import { planBounds } from './snapping'

export type Box = { min: Vec2; max: Vec2 }

export function findRoom(plan: Plan, roomId: string): Room {
  const room = (plan.rooms ?? []).find(r => r.id === roomId)
  if (!room) throw new NotFoundError('That room no longer exists')
  return room
}

/** Outer bounds of a room's walls, including wall thickness. */
export function roomOuterBounds(plan: Plan, room: Room): Box {
  const walls = plan.walls.filter(w => room.wallIds.includes(w.id))
  const t = Math.max(...walls.map(w => w.thickness)) / 2
  const xs = walls.flatMap(w => [w.a.x, w.b.x])
  const ys = walls.flatMap(w => [w.a.y, w.b.y])
  return { min: { x: Math.min(...xs) - t, y: Math.min(...ys) - t }, max: { x: Math.max(...xs) + t, y: Math.max(...ys) + t } }
}

/** Clear floor area inside a room's walls. */
export function roomInterior(plan: Plan, room: Room): Box {
  const walls = plan.walls.filter(w => room.wallIds.includes(w.id))
  const t = Math.max(...walls.map(w => w.thickness)) / 2
  const xs = walls.flatMap(w => [w.a.x, w.b.x])
  const ys = walls.flatMap(w => [w.a.y, w.b.y])
  return { min: { x: Math.min(...xs) + t, y: Math.min(...ys) + t }, max: { x: Math.max(...xs) - t, y: Math.max(...ys) - t } }
}

const inside = (p: Vec2, b: Box) => p.x >= b.min.x && p.x <= b.max.x && p.y >= b.min.y && p.y <= b.max.y

/**
 * Adds a room to a house. Without an origin it goes to the right of everything already drawn,
 * outer wall against outer wall, top edges aligned.
 */
export function addRoomToHouse(plan: Plan, input: RectangularRoomInput, ids: () => string): { plan: Plan; roomId: string } {
  const t = input.thickness ?? 10
  const b = planBounds(plan)
  const origin = input.origin ?? (b ? { x: b.max.x + t / 2 + t, y: b.min.y + t / 2 } : { x: 0, y: 0 })
  return addRectangularRoom(plan, { ...input, origin }, ids)
}

/**
 * Copies a whole pre-built room — its walls, doors, windows and furniture — from another plan
 * (a standalone room project) into a house, to the right of whatever is already there. Every id is
 * freshly generated, so the same room can be copied in more than once, or into more than one house,
 * without clashing with what is already there.
 */
export function mergeRoomInto(house: Plan, source: Plan, name: string, ids: () => string): { plan: Plan; roomId: string } {
  if (source.walls.length === 0) throw new ValidationError('This room has no walls yet')
  const t = source.walls[0].thickness
  const houseBounds = planBounds(house)
  const sourceBounds = planBounds(source)!
  const target = houseBounds ? { x: houseBounds.max.x + 1.5 * t, y: houseBounds.min.y } : { x: 0, y: 0 }
  const delta = sub(target, sourceBounds.min)

  let plan = house
  const wallIds = new Map<string, string>()
  for (const w of source.walls) {
    const id = ids()
    wallIds.set(w.id, id)
    plan = addWall(plan, { ...w, id, a: add(w.a, delta), b: add(w.b, delta) })
  }
  for (const o of source.openings) plan = addOpening(plan, { ...o, id: ids(), wallId: wallIds.get(o.wallId)! })
  for (const f of source.furniture) plan = addFurniture(plan, { ...f, id: ids(), position: add(f.position, delta) })

  const sourceRooms = source.rooms && source.rooms.length > 0 ? source.rooms : [{ id: '', name, wallIds: source.walls.map(w => w.id) }]
  let roomId = ''
  sourceRooms.forEach((r, i) => {
    const id = ids()
    if (i === 0) roomId = id
    plan = addRoomRecord(plan, { id, name: sourceRooms.length > 1 ? r.name : name, wallIds: r.wallIds.map(wid => wallIds.get(wid)!) })
  })
  return { plan, roomId }
}

/** Moves a room's walls (doors and windows ride along) and the furniture standing inside it. */
export function moveRoom(plan: Plan, roomId: string, delta: Vec2): Plan {
  const room = findRoom(plan, roomId)
  const interior = roomInterior(plan, room)
  const move = (p: Vec2) => add(p, delta)
  return {
    ...plan,
    walls: plan.walls.map(w => (room.wallIds.includes(w.id) ? { ...w, a: move(w.a), b: move(w.b) } : w)),
    furniture: plan.furniture.map(f => (!f.locked && inside(f.position, interior) ? { ...f, position: move(f.position) } : f)),
  }
}

/**
 * Turns a room a quarter turn about its centre: +90 one way, -90 the other (the same sense as a
 * furniture item's rotationDeg). Doors and windows ride along on their walls, and unlocked furniture
 * standing inside turns with the room, so the layout is kept. Only quarter turns: rooms stay
 * aligned to the axes, which their size, resize and snapping rely on.
 */
export function rotateRoom(plan: Plan, roomId: string, degrees: 90 | -90): Plan {
  const room = findRoom(plan, roomId)
  const interior = roomInterior(plan, room)
  const outer = roomOuterBounds(plan, room)
  const centre = { x: (outer.min.x + outer.max.x) / 2, y: (outer.min.y + outer.max.y) / 2 }
  // Rounded to 0.1 cm so a quarter turn never leaves cos(90°) dust on wall ends.
  const round = (v: number) => Math.round(v * 10) / 10
  const turn = (p: Vec2): Vec2 => {
    const r = add(centre, rotate(sub(p, centre), degrees))
    return { x: round(r.x), y: round(r.y) }
  }
  const normalised = (deg: number) => ((deg % 360) + 360) % 360
  return {
    ...plan,
    walls: plan.walls.map(w => (room.wallIds.includes(w.id) ? { ...w, a: turn(w.a), b: turn(w.b) } : w)),
    furniture: plan.furniture.map(f =>
      !f.locked && inside(f.position, interior) ? { ...f, position: turn(f.position), rotationDeg: normalised(f.rotationDeg + degrees) } : f,
    ),
  }
}

export function renameRoom(plan: Plan, roomId: string, name: string): Plan {
  findRoom(plan, roomId)
  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > 80) throw new ValidationError('Room name must be 1–80 characters')
  return { ...plan, rooms: (plan.rooms ?? []).map(r => (r.id === roomId ? { ...r, name: trimmed } : r)) }
}

/** Removes a room with its walls, doors and windows. Furniture stays where it is. */
export function removeRoom(plan: Plan, roomId: string): Plan {
  const room = findRoom(plan, roomId)
  return room.wallIds.reduce((p, id) => (p.walls.some(w => w.id === id) ? removeWall(p, id) : p), plan)
}

/**
 * Snaps a room drag: outer walls flush against another room's outer walls (and edges aligned)
 * when within `thresholdCm`, otherwise to a 5 cm grid.
 */
export function snapRoomDelta(plan: Plan, roomId: string, delta: Vec2, thresholdCm = 25): Vec2 {
  const room = findRoom(plan, roomId)
  const b = roomOuterBounds(plan, room)
  const moved = { min: add(b.min, delta), max: add(b.max, delta) }
  let dx = Math.round(delta.x / 5) * 5
  let dy = Math.round(delta.y / 5) * 5
  let bestX = thresholdCm
  let bestY = thresholdCm
  for (const other of plan.rooms ?? []) {
    if (other.id === roomId) continue
    const o = roomOuterBounds(plan, other)
    for (const [mine, theirs] of [
      [moved.min.x, o.max.x],
      [moved.max.x, o.min.x],
      [moved.min.x, o.min.x],
      [moved.max.x, o.max.x],
    ]) {
      const gap = theirs - mine
      if (Math.abs(gap) < bestX) {
        bestX = Math.abs(gap)
        dx = delta.x + gap
      }
    }
    for (const [mine, theirs] of [
      [moved.min.y, o.max.y],
      [moved.max.y, o.min.y],
      [moved.min.y, o.min.y],
      [moved.max.y, o.max.y],
    ]) {
      const gap = theirs - mine
      if (Math.abs(gap) < bestY) {
        bestY = Math.abs(gap)
        dy = delta.y + gap
      }
    }
  }
  return { x: dx, y: dy }
}

/** Clear inside size of a rectangular room, in cm. Height is the tallest of its walls. */
export function roomSize(plan: Plan, room: Room): { width: number; depth: number; height: number } {
  const b = roomInterior(plan, room)
  const height = Math.max(...plan.walls.filter(w => room.wallIds.includes(w.id)).map(w => w.height))
  return { width: b.max.x - b.min.x, depth: b.max.y - b.min.y, height }
}

/**
 * Resizes a room to a new clear inside width, depth and/or ceiling height. The top-left inside
 * corner stays put: the right and bottom walls move. Doors and windows keep their place on the
 * floor; if one would no longer fit on its wall, the resize is refused.
 */
export function resizeRoom(plan: Plan, roomId: string, size: Partial<{ width: number; depth: number; height: number }>): Plan {
  const room = findRoom(plan, roomId)
  const current = roomSize(plan, room)
  const width = size.width ?? current.width
  const depth = size.depth ?? current.depth
  const height = size.height ?? current.height
  if (!(width >= 100 && depth >= 100)) throw new ValidationError('Rooms must be at least 100 × 100 cm')
  if (!(height >= 180)) throw new ValidationError('Ceiling height must be at least 180 cm')
  const walls = plan.walls.filter(w => room.wallIds.includes(w.id))
  const maxX = Math.max(...walls.flatMap(w => [w.a.x, w.b.x]))
  const maxY = Math.max(...walls.flatMap(w => [w.a.y, w.b.y]))
  const dx = width - current.width
  const dy = depth - current.depth
  const eps = 0.01
  const move = (p: Vec2): Vec2 => ({ x: Math.abs(p.x - maxX) < eps ? p.x + dx : p.x, y: Math.abs(p.y - maxY) < eps ? p.y + dy : p.y })

  const moved = new Map(walls.map(w => [w.id, { ...w, a: move(w.a), b: move(w.b), height }]))
  const openings = plan.openings.map(o => {
    const before = plan.walls.find(w => w.id === o.wallId)
    const after = moved.get(o.wallId)
    if (!before || !after) return o
    // Keep the opening where it was on the floor: re-measure its offset from the wall's (moved) start.
    const offset = Math.round((o.offset - dot(sub(after.a, before.a), wallDirection(after))) * 10) / 10
    if (offset < 0 || offset + o.width > wallLength(after)) throw new ValidationError('A door or window would no longer fit on its wall')
    return offset === o.offset ? o : { ...o, offset }
  })
  return { ...plan, walls: plan.walls.map(w => moved.get(w.id) ?? w), openings }
}
