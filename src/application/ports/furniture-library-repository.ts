import type { LibraryItem } from '@/domain/library/library-item'

export interface FurnitureLibraryRepository {
  /** Newest first. */
  list(): Promise<LibraryItem[]>
  /** Returns null when the item does not exist. */
  find(id: string): Promise<LibraryItem | null>
  save(item: LibraryItem): Promise<void>
  /** Throws NotFoundError when the item does not exist. */
  delete(id: string): Promise<void>
}
