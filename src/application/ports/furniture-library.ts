import type { LibraryItem } from '@/domain/furniture/library-item'

export interface FurnitureLibrary {
  /** Items this owner added or placed in their projects, newest first. */
  list(ownerId: string): Promise<LibraryItem[]>
  /** Adds an item that is in no room yet (Add furniture). */
  add(item: LibraryItem, ownerId: string): Promise<void>
}
