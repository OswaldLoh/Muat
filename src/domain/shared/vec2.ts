/** A point or vector on the floor plan, in centimetres. */
export type Vec2 = Readonly<{ x: number; y: number }>

export const vec2 = (x: number, y: number): Vec2 => ({ x, y })
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s })
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
export const length = (a: Vec2): number => Math.hypot(a.x, a.y)
export const distance = (a: Vec2, b: Vec2): number => length(sub(a, b))

export function normalize(a: Vec2): Vec2 {
  const len = length(a)
  if (len === 0) throw new Error('Cannot normalize a zero-length vector')
  return scale(a, 1 / len)
}

/** Perpendicular pointing to the left of `a` (counter-clockwise by 90°). */
export const perpLeft = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x })

export function rotate(a: Vec2, degrees: number): Vec2 {
  const r = (degrees * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c }
}
