import type { LibraryItem } from '@/domain/furniture/library-item'

export interface FurnitureLibrary {
  /** Items placed in this owner's projects, newest first. */
  list(ownerId: string): Promise<LibraryItem[]>
}
