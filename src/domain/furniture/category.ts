import { ValidationError } from '../shared/errors'

/** The categories a fresh database starts with (migration 0008 and the local store seed them). */
export const DEFAULT_CATEGORIES = ['Sofas & chairs', 'Tables', 'Beds', 'Storage', 'Lighting', 'Decor', 'Other'] as const

/**
 * A group in the furniture catalogue, defined by an administrator. Presets refer to it by name, so
 * renaming a category renames it on every preset in it.
 */
export type Category = Readonly<{
  id: string
  name: string
  createdAt: Date
  updatedAt: Date
}>

export function categoryName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (name.length === 0 || name.length > 60) throw new ValidationError('Category name must be 1–60 characters')
  return name
}

/** Names are unique regardless of case and spacing: "Tables" and " tables " are the same category. */
export const sameCategoryName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
