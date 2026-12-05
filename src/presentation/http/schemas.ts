import { z } from 'zod'

/** Request shapes for the API. Validation of domain rules happens in the domain layer. */

/** Absolute URL, or a same-origin path such as /api/files/models/x.glb (local storage). */
const fileUrl = z.union([z.url(), z.string().regex(/^\/(?![/\\])/, 'Expected a URL or an absolute path')])

const vec2 = z.object({ x: z.number(), y: z.number() })
const dims = z.object({ w: z.number(), d: z.number(), h: z.number() })

const wall = z.object({
  id: z.string(),
  a: vec2,
  b: vec2,
  thickness: z.number(),
  height: z.number(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

const opening = z.object({
  id: z.string(),
  wallId: z.string(),
  kind: z.enum(['door', 'window', 'opening']),
  offset: z.number(),
  width: z.number(),
  height: z.number(),
  sill: z.number(),
  swing: z.object({ side: z.enum(['in', 'out']), hinge: z.enum(['start', 'end']) }).optional(),
  model: z.object({ presetId: z.string().min(1).max(100), name: z.string().max(200), modelUrl: fileUrl }).nullable().optional(),
})

const placement = z.enum(['floor', 'wall'])
const mountKind = z.enum(['clock', 'picture', 'mirror', 'shelf', 'tv', 'light', 'other'])

const furniture = z.object({
  id: z.string(),
  name: z.string().min(1),
  dims,
  position: vec2,
  rotationDeg: z.number(),
  elevation: z.number(),
  locked: z.boolean(),
  modelUrl: fileUrl.nullable(),
  generationJobId: z.string().nullable(),
  sourceImageUrl: fileUrl.nullable(),
  priceRM: z.number().nonnegative().nullable(),
  sellerUrl: z.url().nullable(),
  placement: placement.optional(),
  mountKind: mountKind.nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  remark: z.string().trim().max(300).nullable().optional(),
  itemId: z.string().min(1).max(100).nullable().optional(),
})

const room = z.object({ id: z.string(), name: z.string(), wallIds: z.array(z.string()) })

export const planSchema = z.object({
  walls: z.array(wall),
  openings: z.array(opening),
  furniture: z.array(furniture),
  scan: z.object({ url: fileUrl, unitsPerCm: z.number() }).nullable(),
  rooms: z.array(room).optional(),
})

export const createProjectSchema = z.object({ name: z.string(), kind: z.enum(['room', 'house']).optional() })
export const saveProjectSchema = z.object({ name: z.string(), plan: planSchema })
export const extractListingSchema = z.object({ imageUrl: fileUrl })
export const requestGenerationSchema = z.object({
  projectId: z.uuid().nullable().optional(),
  imageUrls: z.array(fileUrl).min(1).max(4),
})

export const presetSchema = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(60),
  dims,
  modelUrl: fileUrl.nullable(),
  sourceImageUrl: fileUrl.nullable(),
  sellerUrl: z.url().nullable(),
  priceRM: z.number().nonnegative().nullable(),
  remark: z.string().trim().max(300).nullable().optional().transform(v => v ?? null),
})

export const categorySchema = z.object({ name: z.string().trim().min(1).max(60) })

export const presetProjectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(['room', 'house']),
  description: z.string().trim().max(500).nullable().optional().transform(v => v ?? null),
  plan: planSchema,
  publish: z.boolean().optional(),
})

/** A new item for "My furniture", made in Add furniture before it is placed in any room. */
export const libraryItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  dims: z.object({ w: z.number().positive().max(10000), d: z.number().positive().max(10000), h: z.number().positive().max(10000) }),
  priceRM: z.number().nonnegative().nullable(),
  sourceImageUrl: fileUrl.nullable(),
  modelUrl: fileUrl.nullable(),
  sellerUrl: z.string().url().nullable().optional().transform(v => v ?? null),
  category: z.string().trim().max(60).nullable().optional().transform(v => v || null),
  remark: z.string().trim().max(200).nullable().optional().transform(v => v || null),
  generationJobId: z.string().max(100).nullable().optional().transform(v => v ?? null),
})

export const loginSchema = z.object({ email: z.string().max(254), password: z.string().max(200) })
export const signupSchema = z.object({ email: z.string().max(254), name: z.string().max(200), password: z.string().max(200) })
