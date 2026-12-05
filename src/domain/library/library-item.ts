import type { MountKind, Placement } from '../plan/plan'
import { type Dimensions, dimensions } from '../shared/dimensions'
import { ValidationError } from '../shared/errors'

/** A furniture piece the user keeps for reuse across projects. */
export type LibraryItem = Readonly<{
  id: string
  name: string
  dims: Dimensions
  modelUrl: string | null
  sourceImageUrl: string | null
  priceRM: number | null
  sellerUrl: string | null
  placement: Placement
  mountKind: MountKind | null
  createdAt: Date
  updatedAt: Date
}>

export type LibraryItemInput = Omit<LibraryItem, 'createdAt' | 'updatedAt'>

const MAX_NAME = 120

/** Validates input and stamps times. `createdAt` is kept when updating an existing item. */
export function buildLibraryItem(input: LibraryItemInput, now: Date, createdAt: Date = now): LibraryItem {
  const name = input.name.trim()
  if (name.length < 1 || name.length > MAX_NAME) throw new ValidationError(`Name must be 1 to ${MAX_NAME} characters`)
  if (input.priceRM !== null && !(input.priceRM >= 0)) throw new ValidationError('Price cannot be negative')
  const placement = input.placement
  if (placement !== 'floor' && placement !== 'wall') throw new ValidationError('Placement must be floor or wall')
  return {
    ...input,
    name,
    dims: dimensions(input.dims.w, input.dims.d, input.dims.h),
    mountKind: placement === 'wall' ? (input.mountKind ?? 'other') : null,
    createdAt,
    updatedAt: now,
  }
}
