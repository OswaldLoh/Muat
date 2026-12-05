import type { LibraryItem } from '@/domain/furniture/library-item'

export interface FurnitureLibrary {
  /** One user's furniture, newest first. */
  list(ownerId: string): Promise<LibraryItem[]>
  /** Adds an item that is in no room yet (Add furniture). */
  add(item: LibraryItem): Promise<void>
  /** An item of someone's furniture (not a catalogue preset), with its ownerId. Throws NotFoundError. */
  get(id: string): Promise<LibraryItem>
  /** Saves name, size, price, photo, model and category of an existing item. Throws NotFoundError. */
  update(item: LibraryItem): Promise<void>
}
