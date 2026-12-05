import type { Dimensions } from '../shared/dimensions'

/**
 * An entry in the user's furniture library: a real product with its true size and, once made,
 * its 3D model. Placing it in a room creates a Furniture item that points back here (itemId).
 */
export type LibraryItem = Readonly<{
  id: string
  /** The user whose furniture this is. */
  ownerId?: string | null
  name: string
  dims: Dimensions
  modelUrl: string | null
  sourceImageUrl: string | null
  sellerUrl: string | null
  category: string | null
  remark: string | null
  priceRM: number | null
  generationJobId: string | null
  /** Name of a project the item is placed in, if any. */
  usedIn: string | null
  /** One placement of the item (room + item id), to open it in the furniture editor. Null if in no room. */
  usedAt: Readonly<{ projectId: string; furnitureId: string }> | null
  createdAt: Date
}>
