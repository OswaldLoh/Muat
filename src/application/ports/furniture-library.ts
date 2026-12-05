import type { LibraryItem } from '@/domain/furniture/library-item'

export interface FurnitureLibrary {
  /** Newest first. */
  list(): Promise<LibraryItem[]>
  /** Adds an item that is in no room yet (Add furniture). */
  add(item: LibraryItem): Promise<void>
}
