import { ValidationError } from './errors'

/** Real-world size of an item in centimetres: width (x), depth (y), height (z). */
export type Dimensions = Readonly<{ w: number; d: number; h: number }>

const isPositive = (v: number) => Number.isFinite(v) && v > 0

export function dimensions(w: number, d: number, h: number): Dimensions {
  if (![w, d, h].every(isPositive)) {
    throw new ValidationError(`Dimensions must be positive centimetres, got ${w} × ${d} × ${h}`)
  }
  return { w, d, h }
}

export const formatDimensions = ({ w, d, h }: Dimensions) => `${w} × ${d} × ${h} cm`
