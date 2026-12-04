import { dimensions } from '@/domain/shared/dimensions'
import type { Furniture, Plan } from '@/domain/plan/plan'
import { addOpening, addWall, emptyPlan } from '@/domain/plan/plan-operations'

/**
 * 400 × 300 cm room, walls 10 cm thick and 270 cm high, corners at (0,0) and (400,300).
 * An 80 cm door on the top wall (x 50–130) swings into the room.
 */
export function roomWithDoor(): Plan {
  const corners = [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
    { x: 400, y: 300 },
    { x: 0, y: 300 },
  ]
  let plan = emptyPlan()
  corners.forEach((a, i) => {
    plan = addWall(plan, { id: `w${i}`, a, b: corners[(i + 1) % 4], thickness: 10, height: 270 })
  })
  return addOpening(plan, {
    id: 'door',
    wallId: 'w0',
    kind: 'door',
    offset: 50,
    width: 80,
    height: 210,
    sill: 0,
    swing: { side: 'in', hinge: 'start' },
  })
}

export function item(id: string, overrides: Partial<Furniture> & { at: { x: number; y: number } }): Furniture {
  const { at, ...rest } = overrides
  return {
    id,
    name: id,
    dims: dimensions(50, 50, 50),
    position: at,
    rotationDeg: 0,
    elevation: 0,
    locked: false,
    modelUrl: null,
    generationJobId: null,
    sourceImageUrl: null,
    priceRM: null,
    sellerUrl: null,
    ...rest,
  }
}
