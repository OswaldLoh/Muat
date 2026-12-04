import { NotFoundError, ValidationError } from '../shared/errors'
import { type Vec2, add } from '../shared/vec2'
import type { Plan, Room } from './plan'
import { addRectangularRoom, type RectangularRoomInput } from './room-templates'
import { removeWall } from './plan-operations'
import { planBounds } from './snapping'

export type Box = { min: Vec2; max: Vec2 }

export function findRoom(plan: Plan, roomId: string): Room {
  const room = (plan.rooms ?? []).find(r => r.id === roomId)
  if (!room) throw new NotFoundError(`Room ${roomId} not found`)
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
