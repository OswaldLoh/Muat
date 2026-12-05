import type { LibraryItem } from '@/domain/furniture/library-item'
import type { FurnitureLibrary } from '../ports/furniture-library'

export class ListFurnitureLibrary {
  constructor(private readonly library: FurnitureLibrary) {}

  execute(): Promise<LibraryItem[]> {
    return this.library.list()
  }
}
