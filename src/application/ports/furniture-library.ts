import type { LibraryItem } from '@/domain/furniture/library-item'

export interface FurnitureLibrary {
  /** Newest first. */
  list(): Promise<LibraryItem[]>
}
