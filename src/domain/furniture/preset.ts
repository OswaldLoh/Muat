import type { Dimensions } from '../shared/dimensions'
import { ValidationError } from '../shared/errors'

/** The name of a category from the categories table (see category.ts); checked by the use cases. */
export type PresetCategory = string

/**
 * A catalogue item added by an administrator. Every user can place it; placements reuse it (its
 * id becomes their itemId), so the 3D model is shared, not copied.
 */
export type Preset = Readonly<{
  id: string
  name: string
  category: PresetCategory
  dims: Dimensions
  modelUrl: string | null
  sourceImageUrl: string | null
  sellerUrl: string | null
  priceRM: number | null
  /** Required when the category is "Other" (what the item is); null for every other category. */
  remark: string | null
  createdAt: Date
}>

/** "Other" (any case) asks the administrator for a remark. */
export const needsRemark = (category: string) => category.trim().toLowerCase() === 'other'

export type NewPresetInput = Omit<Preset, 'id' | 'createdAt'>

export function newPreset(input: NewPresetInput & { id: string; now: Date }): Preset {
  const name = input.name.trim()
  if (name.length === 0 || name.length > 200) throw new ValidationError('Name must be 1–200 characters')
  if (input.category.trim().length === 0) throw new ValidationError('Choose a category')
  const { w, d, h } = input.dims
  if (![w, d, h].every(v => Number.isFinite(v) && v > 0 && v <= 2000)) throw new ValidationError('Width, depth and height must be between 0 and 2000 cm')
  if (input.priceRM !== null && !(input.priceRM >= 0)) throw new ValidationError('Price cannot be negative')
  const remark = needsRemark(input.category) ? (input.remark ?? '').trim() : ''
  if (needsRemark(input.category) && remark.length === 0) throw new ValidationError('Add a remark: say what this "Other" item is')
  if (remark.length > 300) throw new ValidationError('Remark must be at most 300 characters')
  return {
    id: input.id,
    name,
    category: input.category,
    dims: { w, d, h },
    modelUrl: input.modelUrl,
    sourceImageUrl: input.sourceImageUrl,
    sellerUrl: input.sellerUrl,
    priceRM: input.priceRM,
    remark: remark || null,
    createdAt: input.now,
  }
}
