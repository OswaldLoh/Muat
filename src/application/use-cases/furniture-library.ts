import type { LibraryItem } from '@/domain/furniture/library-item'
import type { FurnitureLibrary } from '../ports/furniture-library'
import type { Clock, IdGenerator } from '../ports/system'
import { ValidationError } from '@/domain/shared/errors'
import { assertOwns } from '@/domain/user/access'
import type { Actor } from '@/domain/user/user'

export class ListFurnitureLibrary {
  constructor(private readonly library: FurnitureLibrary) {}

  execute(input: { actor: Actor }): Promise<LibraryItem[]> {
    return this.library.list(input.actor.id)
  }
}

type NewLibraryItem = Omit<LibraryItem, 'id' | 'ownerId' | 'usedIn' | 'usedAt' | 'createdAt'>

const NOT_FOUND = 'That item is no longer in your furniture'

async function ownItem(library: FurnitureLibrary, id: string, actor: Actor): Promise<LibraryItem> {
  const item = await library.get(id)
  assertOwns(item, actor, NOT_FOUND)
  return item
}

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

  async execute({ actor, ...input }: { actor: Actor } & NewLibraryItem): Promise<LibraryItem> {
    const name = input.name.trim()
    if (!name) throw new ValidationError('Give the item a name')
    const { w, d, h } = input.dims
    if (![w, d, h].every(v => Number.isFinite(v) && v > 0)) throw new ValidationError('Width, depth and height must be above 0')
    const item: LibraryItem = { ...input, name, id: this.ids.next(), ownerId: actor.id, usedIn: null, usedAt: null, createdAt: this.clock.now() }
    await this.library.add(item)
    return item
  }
}

/** Opens one item of "My furniture", e.g. one saved from Add furniture that is in no room yet. */
export class GetLibraryItem {
  constructor(private readonly library: FurnitureLibrary) {}

  execute(input: { actor: Actor; id: string }): Promise<LibraryItem> {
    return ownItem(this.library, input.id, input.actor)
  }
}

/** Saves edits to an item of "My furniture" from its focused editor (/app/furniture/[id]). */
export class UpdateLibraryItem {
  constructor(private readonly library: FurnitureLibrary) {}

  async execute({ actor, ...input }: { actor: Actor; id: string } & NewLibraryItem): Promise<LibraryItem> {
    const current = await ownItem(this.library, input.id, actor)
    const name = input.name.trim()
    if (!name) throw new ValidationError('Give the item a name')
    const { w, d, h } = input.dims
    if (![w, d, h].every(v => Number.isFinite(v) && v > 0)) throw new ValidationError('Width, depth and height must be above 0')
    const item: LibraryItem = { ...current, ...input, name }
    await this.library.update(item)
    return item
  }
}
