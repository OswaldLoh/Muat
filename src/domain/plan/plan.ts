import type { Dimensions } from '../shared/dimensions'
import type { Vec2 } from '../shared/vec2'

/** A straight wall along its centreline from `a` to `b`. All values in cm. */
export type Wall = Readonly<{
  id: string
  a: Vec2
  b: Vec2
  thickness: number
  height: number
  /** Paint colour as #rrggbb, shown in 3D and walk mode. Absent = the default off-white. */
  color?: string
}>

/**
 * Which way a door swings. `side: 'in'` is the left-hand side when walking from wall.a to wall.b;
 * `hinge` is the opening's end nearest wall.a ('start') or wall.b ('end').
 */
export type DoorSwing = Readonly<{ side: 'in' | 'out'; hinge: 'start' | 'end' }>

export type Opening = Readonly<{
  id: string
  wallId: string
  kind: 'door' | 'window' | 'opening'
  /** Distance from wall.a to the opening's near edge, along the wall. */
  offset: number
  width: number
  height: number
  /** Height of the opening's bottom edge above the floor (0 for doors). */
  sill: number
  /** Required for doors, absent otherwise. */
  swing?: DoorSwing
}>

/** Where an item stands: on the floor, or hung on a wall (clock, picture, wall shelf). Plans saved before this existed mean 'floor'. */
export type Placement = 'floor' | 'wall'

/** What a wall item is, which sets its default mounting height. */
export type MountKind = 'clock' | 'picture' | 'mirror' | 'shelf' | 'tv' | 'light' | 'other'

export type Furniture = Readonly<{
  id: string
  name: string
  /** True size. The 3D model is scaled to exactly these dimensions. */
  dims: Dimensions
  /** Centre of the footprint on the plan. */
  position: Vec2
  /** Rotation around the vertical axis, degrees, counter-clockwise. */
  rotationDeg: number
  /** Height of the item's base above the floor (shelves, wall-mounted TVs). */
  elevation: number
  locked: boolean
  /** Null while the item is a true-size placeholder waiting for its Hi3D model. */
  modelUrl: string | null
  generationJobId: string | null
  sourceImageUrl: string | null
  priceRM: number | null
  sellerUrl: string | null
  /** Optional so plans saved before wall items existed still load. */
  placement?: Placement
  /** Only meaningful for wall items. */
  mountKind?: MountKind | null
  /**
   * The furniture library entry (3D model, photo, seller) this item uses. Absent for an item not yet
   * saved, or one saved before the library existed: it then becomes its own library entry on save.
   */
  itemId?: string | null
}>

/** A named room made of some of the plan's walls (houses hold several). */
export type Room = Readonly<{ id: string; name: string; wallIds: readonly string[] }>

/** Imported room scan used as a tracing reference in the workspace. */
export type ScanReference = Readonly<{ url: string; unitsPerCm: number }>

export type Plan = Readonly<{
  walls: readonly Wall[]
  openings: readonly Opening[]
  furniture: readonly Furniture[]
  scan: ScanReference | null
  /** Optional for plans saved before rooms existed. */
  rooms?: readonly Room[]
}>
