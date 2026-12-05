import { distancePointToSegment, polygonsOverlap } from '../geometry/polygon'
import type { Dimensions } from '../shared/dimensions'
import { type Vec2, add, dot, perpLeft, scale, sub } from '../shared/vec2'
import type { Furniture, MountKind, Plan, Wall } from './plan'
import { furnitureFootprint, verticalRange, verticallyOverlap, wallDirection, wallLength } from './plan-geometry'

/**
 * Typical height of an item's centre above the floor, by kind. The item's base (its `elevation`)
 * is this minus half its height, so a tall bookshelf and a small clock both end up where people expect.
 */
export const MOUNT_PRESETS: Readonly<Record<MountKind, Readonly<{ label: string; centreCm: number }>>> = {
  clock: { label: 'Clock', centreCm: 180 },
  picture: { label: 'Picture or graffiti', centreCm: 150 },
  mirror: { label: 'Mirror', centreCm: 150 },
  shelf: { label: 'Wall shelf or bookshelf', centreCm: 130 },
  tv: { label: 'TV', centreCm: 110 },
  light: { label: 'Wall lamp', centreCm: 190 },
  other: { label: 'Other wall item', centreCm: 140 },
}

export const MOUNT_KINDS = Object.keys(MOUNT_PRESETS) as MountKind[]

/** Base height for a wall item of this kind and height, kept inside the wall. */
export function defaultMountElevation(kind: MountKind, heightCm: number, wallHeightCm = 270): number {
  const base = MOUNT_PRESETS[kind].centreCm - heightCm / 2
  const highest = Math.max(0, wallHeightCm - heightCm)
  return Math.round(Math.min(Math.max(0, base), highest))
}

export const isWallMounted = (f: Pick<Furniture, 'placement'>): boolean => f.placement === 'wall'

/** Where a wall item sits: flush against one wall face, facing into the room. */
export type WallPose = Readonly<{ position: Vec2; rotationDeg: number; wallId: string }>

const round2 = (v: number) => Math.round(v * 100) / 100
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const norm360 = (deg: number) => ((deg % 360) + 360) % 360

/** Pose for an item of `dims` hung on the wall nearest `point`, on the side of the wall `point` is on. */
export function poseOnWall(plan: Plan, dims: Dimensions, point: Vec2): WallPose | null {
  let wall: Wall | null = null
  let best = Infinity
  for (const w of plan.walls) {
    const d = distancePointToSegment(point, w.a, w.b)
    if (d < best) {
      best = d
      wall = w
    }
  }
  if (!wall) return null
  return poseOnSpecificWall(wall, dims, dot(sub(point, wall.a), wallDirection(wall)), Math.sign(dot(sub(point, wall.a), perpLeft(wallDirection(wall)))) || 1)
}

/** Pose at `along` cm from the wall's start, on the left (+1) or right (-1) face. The item stays inside the wall's length. */
function poseOnSpecificWall(wall: Wall, dims: Dimensions, along: number, sideSign: number): WallPose {
  const u = wallDirection(wall)
  const normal = scale(perpLeft(u), sideSign)
  const len = wallLength(wall)
  const margin = dims.w / 2 + wall.thickness / 2
  const t = len >= 2 * margin ? clamp(along, margin, len - margin) : len / 2
  const centre = add(add(wall.a, scale(u, t)), scale(normal, wall.thickness / 2 + dims.d / 2))
  // An item at rotation 0 faces +y; turn it so its front faces along `normal`, into the room.
  const rotationDeg = norm360(round2((Math.atan2(-normal.x, normal.y) * 180) / Math.PI))
  return { position: { x: round2(centre.x), y: round2(centre.y) }, rotationDeg, wallId: wall.id }
}

function probe(dims: Dimensions, pose: WallPose, elevation: number): Furniture {
  return {
    id: '__wall-probe__',
    name: '',
    dims,
    position: pose.position,
    rotationDeg: pose.rotationDeg,
    elevation,
    locked: false,
    modelUrl: null,
    generationJobId: null,
    sourceImageUrl: null,
    priceRM: null,
    sellerUrl: null,
    placement: 'wall',
  }
}

/**
 * A free spot to hang a new wall item: the middle of the longest wall that has room, on the side
 * facing the middle of the plan, clear of doors and windows at that height and of other items.
 * Falls back to the middle of the longest wall when nothing is free.
 */
export function findWallSpot(plan: Plan, dims: Dimensions, elevation: number): WallPose | null {
  if (plan.walls.length === 0) return null
  const xs = plan.walls.flatMap(w => [w.a.x, w.b.x])
  const ys = plan.walls.flatMap(w => [w.a.y, w.b.y])
  const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
  const range: [number, number] = [elevation, elevation + dims.h]
  const walls = [...plan.walls].sort((a, b) => wallLength(b) - wallLength(a))
  const step = 10

  const free = (wall: Wall, pose: WallPose, along: number) => {
    const covered = plan.openings.some(
      o =>
        o.wallId === wall.id &&
        verticallyOverlap(range, [o.sill, o.sill + o.height]) &&
        along - dims.w / 2 < o.offset + o.width &&
        o.offset < along + dims.w / 2,
    )
    if (covered) return false
    const footprint = furnitureFootprint(probe(dims, pose, elevation))
    return !plan.furniture.some(f => verticallyOverlap(range, verticalRange(f)) && polygonsOverlap(footprint, furnitureFootprint(f)))
  }

  for (const wall of walls) {
    const u = wallDirection(wall)
    const len = wallLength(wall)
    const sideSign = Math.sign(dot(sub(middle, wall.a), perpLeft(u))) || 1
    for (let i = 0; i <= Math.ceil(len / step); i++) {
      for (const dir of i === 0 ? [1] : [1, -1]) {
        const along = len / 2 + dir * i * step
        if (along < 0 || along > len) continue
        const pose = poseOnSpecificWall(wall, dims, along, sideSign)
        if (free(wall, pose, along)) return pose
      }
    }
  }
  const wall = walls[0]
  const sideSign = Math.sign(dot(sub(middle, wall.a), perpLeft(wallDirection(wall)))) || 1
  return poseOnSpecificWall(wall, dims, wallLength(wall) / 2, sideSign)
}
