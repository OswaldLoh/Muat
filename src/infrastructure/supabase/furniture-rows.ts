import type { Furniture, MountKind, Placement, Plan } from '@/domain/plan/plan'
import type { Project } from '@/domain/project/project'

/**
 * Row shapes and pure conversions between a project (furniture inside its plan, as the domain and
 * the editor use it) and the database (furniture_items + project_furniture, see migration 0005).
 * Kept free of I/O so the mapping can be unit-tested.
 */

export type FurnitureItemRow = {
  id: string
  name: string
  w: number
  d: number
  h: number
  price_rm: number | null
  seller_url: string | null
  source_image_url: string | null
  model_url: string | null
  generation_job_id: string | null
  /** Set on catalogue presets and on items added with a category (Upload a .glb). */
  category?: string | null
  remark?: string | null
  created_at?: string
}

/** Item row as sent to save_project(): `owned` decides whether the save may overwrite it. */
export type SavedItemRow = FurnitureItemRow & { owned: boolean }

export type PlacementRow = {
  id: string
  furniture_item_id: string
  name: string
  w: number
  d: number
  h: number
  price_rm: number | null
  x: number
  y: number
  elevation: number
  rotation_deg: number
  locked: boolean
  sort_order: number
}

export type PlacementWithItem = PlacementRow & { furniture_items: FurnitureItemRow | null }

/**
 * Wall-mounting is stored beside the plan JSON (not in the furniture tables) so it needs no change to
 * save_project(). Floor items are the default and are not listed.
 */
export type WallMeta = Record<string, { placement: Placement; mountKind: MountKind | null }>

export function wallMetaOf(furniture: readonly Furniture[]): WallMeta {
  return Object.fromEntries(
    furniture.filter(f => f.placement === 'wall').map(f => [f.id, { placement: 'wall' as const, mountKind: f.mountKind ?? 'other' }]),
  )
}

export type ProjectRow = {
  id: string
  name: string
  kind: 'room' | 'house' | null
  plan: Plan & { wallItems?: WallMeta }
  share_token: string | null
  /** Set by the server after save_project (migration 0016); never sent to it. */
  owner_id?: string | null
  is_preset?: boolean
  description?: string | null
  published_at?: string | null
  created_at: string
  updated_at: string
}

export type ProjectRowWithFurniture = ProjectRow & { project_furniture?: PlacementWithItem[] | null }

/** The library entry an item uses: the one it was reused from, or itself when it is new. */
export const itemIdOf = (f: Furniture) => f.itemId || f.id

/** Splits furniture into library items (one per item id) and placements, ready for save_project(). */
export function splitFurniture(furniture: readonly Furniture[]): { items: SavedItemRow[]; placements: PlacementRow[] } {
  const items = new Map<string, SavedItemRow>()
  furniture.forEach(f => {
    const id = itemIdOf(f)
    const owned = id === f.id
    const row: SavedItemRow = {
      id,
      name: f.name,
      w: f.dims.w,
      d: f.dims.d,
      h: f.dims.h,
      price_rm: f.priceRM,
      seller_url: f.sellerUrl,
      source_image_url: f.sourceImageUrl,
      model_url: f.modelUrl,
      generation_job_id: f.generationJobId,
      category: f.category ?? null,
      remark: f.remark ?? null,
      owned,
    }
    const seen = items.get(id)
    // One row per item: the owning placement's values win, gaps filled from copies of the same item.
    if (!seen) items.set(id, row)
    else if (owned) items.set(id, mergeMissing(row, seen))
    else items.set(id, mergeMissing(seen, row))
  })
  const placements = furniture.map((f, i): PlacementRow => ({
    id: f.id,
    furniture_item_id: itemIdOf(f),
    name: f.name,
    w: f.dims.w,
    d: f.dims.d,
    h: f.dims.h,
    price_rm: f.priceRM,
    x: f.position.x,
    y: f.position.y,
    elevation: f.elevation,
    rotation_deg: f.rotationDeg,
    locked: f.locked,
    sort_order: i,
  }))
  return { items: [...items.values()], placements }
}

function mergeMissing(base: SavedItemRow, other: SavedItemRow): SavedItemRow {
  return {
    ...base,
    seller_url: base.seller_url ?? other.seller_url,
    source_image_url: base.source_image_url ?? other.source_image_url,
    model_url: base.model_url ?? other.model_url,
    generation_job_id: base.generation_job_id ?? other.generation_job_id,
    category: base.category ?? other.category ?? null,
    remark: base.remark ?? other.remark ?? null,
  }
}

/** Placement + its library item back to the editor's furniture shape. */
export function joinFurniture(placements: readonly PlacementWithItem[]): Furniture[] {
  return [...placements]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(p => ({
      id: p.id,
      name: p.name,
      dims: { w: p.w, d: p.d, h: p.h },
      position: { x: p.x, y: p.y },
      rotationDeg: p.rotation_deg,
      elevation: p.elevation,
      locked: p.locked,
      modelUrl: p.furniture_items?.model_url ?? null,
      generationJobId: p.furniture_items?.generation_job_id ?? null,
      sourceImageUrl: p.furniture_items?.source_image_url ?? null,
      priceRM: p.price_rm,
      sellerUrl: p.furniture_items?.seller_url ?? null,
      // Only items with a category carry these keys, so older items keep their exact shape.
      ...(p.furniture_items?.category ? { category: p.furniture_items.category, remark: p.furniture_items.remark ?? null } : {}),
      itemId: p.furniture_item_id,
    }))
}

/**
 * A plan still holding furniture in its JSON was last saved before furniture had its own tables
 * (or by code deployed before them): that copy is the newest, so it wins. The app's saves always
 * empty the JSON array and write the tables instead.
 */
export function toProject(row: ProjectRowWithFurniture): Project {
  const { wallItems, ...plan } = row.plan
  const legacy = plan.furniture ?? []
  const joined = legacy.length > 0 ? legacy : joinFurniture(row.project_furniture ?? [])
  const furniture = joined.map(f => (wallItems?.[f.id] ? { ...f, ...wallItems[f.id] } : f))
  return {
    id: row.id,
    name: row.name,
    kind: row.kind ?? 'room',
    plan: { ...plan, furniture },
    ownerId: row.owner_id ?? null,
    shareToken: row.share_token,
    isPreset: row.is_preset ?? false,
    description: row.description ?? null,
    publishedAt: row.published_at ? new Date(row.published_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

/** Arguments for save_project(): the plan is stored without furniture, which goes to its tables. */
export function toSaveArgs(p: Project): { p_project: ProjectRow; p_items: SavedItemRow[]; p_placements: PlacementRow[] } {
  const { items, placements } = splitFurniture(p.plan.furniture)
  return {
    p_project: {
      id: p.id,
      name: p.name,
      kind: p.kind,
      plan: { ...p.plan, furniture: [], wallItems: wallMetaOf(p.plan.furniture) },
      share_token: p.shareToken,
      created_at: p.createdAt.toISOString(),
      updated_at: p.updatedAt.toISOString(),
    },
    p_items: items,
    p_placements: placements,
  }
}

/**
 * Arguments for save_preset_project(): same shape as toSaveArgs() but without the library-item
 * side (presets reuse catalogue furniture only — see the admin page's validation) and with the
 * description blurb shown in Suggested.
 */
export function toPresetSaveArgs(p: Project): { p_project: ProjectRow & { description: string | null }; p_placements: PlacementRow[] } {
  const { placements } = splitFurniture(p.plan.furniture)
  return {
    p_project: {
      id: p.id,
      name: p.name,
      kind: p.kind,
      plan: { ...p.plan, furniture: [] },
      share_token: p.shareToken,
      description: p.description ?? null,
      published_at: p.publishedAt ? p.publishedAt.toISOString() : null,
      created_at: p.createdAt.toISOString(),
      updated_at: p.updatedAt.toISOString(),
    },
    p_placements: placements,
  }
}
