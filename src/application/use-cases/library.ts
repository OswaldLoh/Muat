import { buildLibraryItem, type LibraryItem, type LibraryItemInput } from '@/domain/library/library-item'
import type { FurnitureLibraryRepository } from '../ports/furniture-library-repository'
import type { Clock } from '../ports/system'

export class ListLibrary {
  constructor(private readonly library: FurnitureLibraryRepository) {}

  execute(): Promise<LibraryItem[]> {
    return this.library.list()
  }
}

/** Creates the item, or updates it in place (keeping its creation time) when the id exists. */
export class SaveLibraryItem {
  constructor(
    private readonly library: FurnitureLibraryRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: LibraryItemInput): Promise<LibraryItem> {
    const existing = await this.library.find(input.id)
    const item = buildLibraryItem(input, this.clock.now(), existing?.createdAt)
    await this.library.save(item)
    return item
  }
}

export class DeleteLibraryItem {
  constructor(private readonly library: FurnitureLibraryRepository) {}

  execute(input: { id: string }): Promise<void> {
    return this.library.delete(input.id)
  }
}
