import type { LibraryItem } from '@/domain/furniture/library-item'
import type { FurnitureLibrary } from '../ports/furniture-library'
import type { Clock, IdGenerator } from '../ports/system'
import { ValidationError } from '@/domain/shared/errors'

export class ListFurnitureLibrary {
  constructor(private readonly library: FurnitureLibrary) {}

  execute(input: { ownerId: string }): Promise<LibraryItem[]> {
    return this.library.list(input.ownerId)
  }
}

type NewLibraryItem = Omit<LibraryItem, 'id' | 'usedIn' | 'usedAt' | 'createdAt'> & { ownerId: string }

/**
 * Add furniture's Save: the item goes into "My furniture" without a room, so it can be placed in any
 * room later from Add furniture → My furniture. A photo-only item stays a true-size box until its
 * Hi3D job (generationJobId) or an uploaded .glb gives it a model.
 */
export class AddLibraryItem {
  constructor(
    private readonly library: FurnitureLibrary,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: NewLibraryItem): Promise<LibraryItem> {
    const { ownerId, ...fields } = input
    const name = fields.name.trim()
    if (!name) throw new ValidationError('Give the item a name')
    const { w, d, h } = fields.dims
    if (![w, d, h].every(v => Number.isFinite(v) && v > 0)) throw new ValidationError('Width, depth and height must be above 0')
    const item: LibraryItem = { ...fields, name, id: this.ids.next(), usedIn: null, usedAt: null, createdAt: this.clock.now() }
    await this.library.add(item, ownerId)
    return item
  }
}
