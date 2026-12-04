import type { Vec2 } from '@/domain/shared/vec2'

/**
 * The domain works in centimetres on a plan with x to the right and y down the screen.
 * The scene works in metres: plan (x, y) becomes world (x, height, y), so a top-down camera
 * with "up" = -z shows the plan the same way round as the 2D builder.
 */
export const CM = 0.01

export const m = (cm: number) => cm * CM

export const toWorld = (p: Vec2, heightCm = 0): [number, number, number] => [p.x * CM, heightCm * CM, p.y * CM]

export const fromWorld = (x: number, z: number): Vec2 => ({ x: x / CM, y: z / CM })

/** Plan rotation is counter-clockwise in plan coordinates; around world Y that is the negative angle. */
export const yawOf = (rotationDeg: number) => (-rotationDeg * Math.PI) / 180

export const COLORS = {
  teal: '#245F50',
  tealLight: '#8cc7b8',
  fail: '#A01F16',
  tight: '#b07a00',
  wall2d: '#323836',
  wall3d: '#f3f4f1',
  floor: '#e7e0d3',
  ink: '#201F20',
  glass: '#9fc6d6',
} as const
