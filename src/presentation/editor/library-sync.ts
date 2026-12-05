import type { Furniture } from '@/domain/plan/plan'
import { api } from './api'

/**
 * Keeps "My furniture" up to date: every placed item with a library id is saved (or updated, for
 * example once its 3D model arrives). Never blocks or fails the editor: the library is a convenience.
 */
export function syncLibraryItem(item: Furniture | undefined): void {
  if (!item?.libraryId) return
  const placement = item.placement ?? 'floor'
  void api
    .saveLibraryItem(item.libraryId, {
      name: item.name,
      dims: item.dims,
      modelUrl: item.modelUrl,
      sourceImageUrl: item.sourceImageUrl,
      priceRM: item.priceRM,
      sellerUrl: item.sellerUrl,
      placement,
      mountKind: placement === 'wall' ? (item.mountKind ?? 'other') : null,
    })
    .catch(() => {})
}
