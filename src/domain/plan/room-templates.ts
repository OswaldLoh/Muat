import { ValidationError } from '../shared/errors'
import type { Vec2 } from '../shared/vec2'
import type { Plan } from './plan'
import { addOpening, addRoomRecord, addWall, emptyPlan } from './plan-operations'

export type RectangularRoomInput = Readonly<{
  /** Clear interior width (x) in cm, wall face to wall face. */
  width: number
  /** Clear interior depth (y) in cm. */
  depth: number
  /** Ceiling height in cm. */
  height: number
  thickness?: number
  /** Adds an 80 × 210 cm door, swinging in, on the first wall. */
  withDoor?: boolean
  /** Room name shown on the plan. */
  name?: string
  /** Inside corner (top-left) of the room; defaults to (0, 0). */
  origin?: Vec2
}>

/**
 * A four-wall room whose *interior* is exactly width × depth. Wall centrelines sit half a wall
 * thickness outside the interior, so the inside corner is at (0, 0) and the opposite one at
 * (width, depth).
 */
export function rectangularRoom(input: RectangularRoomInput, ids: () => string): Plan {
  return addRectangularRoom(emptyPlan(), input, ids).plan
}

/** Adds a four-wall room (and its room record) to an existing plan. */
export function addRectangularRoom(base: Plan, input: RectangularRoomInput, ids: () => string): { plan: Plan; roomId: string } {
  const t = input.thickness ?? 10
  const o = input.origin ?? { x: 0, y: 0 }
  if (!(input.width >= 100 && input.depth >= 100)) throw new ValidationError('Rooms must be at least 100 × 100 cm')
  if (!(input.height >= 180)) throw new ValidationError('Ceiling height must be at least 180 cm')
  const h = t / 2
  const corners = [
    { x: o.x - h, y: o.y - h },
    { x: o.x + input.width + h, y: o.y - h },
    { x: o.x + input.width + h, y: o.y + input.depth + h },
    { x: o.x - h, y: o.y + input.depth + h },
  ]
  let plan = base
  const wallIds: string[] = []
  corners.forEach((a, i) => {
    const id = ids()
    wallIds.push(id)
    plan = addWall(plan, { id, a, b: corners[(i + 1) % 4], thickness: t, height: input.height })
  })
  if (input.withDoor) {
    const doorWidth = Math.min(80, input.width - 20)
    plan = addOpening(plan, {
      id: ids(),
      wallId: wallIds[0],
      kind: 'door',
      offset: Math.min(40, input.width + t - doorWidth - 10),
      width: doorWidth,
      height: Math.min(210, input.height - 10),
      sill: 0,
      // Walls run clockwise on screen, so the left-hand side of the first wall faces the interior.
      swing: { side: 'in', hinge: 'start' },
    })
  }
  const roomId = ids()
  plan = addRoomRecord(plan, { id: roomId, name: input.name?.trim() || 'Room', wallIds })
  return { plan, roomId }
}
