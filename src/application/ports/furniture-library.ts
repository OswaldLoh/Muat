import type { LibraryItem } from '@/domain/furniture/library-item'

export interface FurnitureLibrary {
  /** Newest first. */
  list(): Promise<LibraryItem[]>
  /** Adds an item that is in no room yet (Add furniture). */
  add(item: LibraryItem): Promise<void>
  /** One of the user's items (not a catalogue preset). Throws NotFoundError. */
  get(id: string): Promise<LibraryItem>
  /** Saves name, size, price, photo, model and category of an existing item. Throws NotFoundError. */
  update(item: LibraryItem): Promise<void>
}
