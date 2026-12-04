import { z } from 'zod'

/** Request shapes for the API. Validation of domain rules happens in the domain layer. */

const vec2 = z.object({ x: z.number(), y: z.number() })
const dims = z.object({ w: z.number(), d: z.number(), h: z.number() })

const wall = z.object({ id: z.string(), a: vec2, b: vec2, thickness: z.number(), height: z.number() })

const opening = z.object({
  id: z.string(),
  wallId: z.string(),
  kind: z.enum(['door', 'window', 'opening']),
  offset: z.number(),
  width: z.number(),
  height: z.number(),
  sill: z.number(),
  swing: z.object({ side: z.enum(['in', 'out']), hinge: z.enum(['start', 'end']) }).optional(),
})

const furniture = z.object({
  id: z.string(),
  name: z.string().min(1),
  dims,
  position: vec2,
  rotationDeg: z.number(),
  elevation: z.number(),
  locked: z.boolean(),
  modelUrl: z.url().nullable(),
  generationJobId: z.string().nullable(),
  sourceImageUrl: z.url().nullable(),
  priceRM: z.number().nonnegative().nullable(),
  sellerUrl: z.url().nullable(),
})

export const planSchema = z.object({
  walls: z.array(wall),
  openings: z.array(opening),
  furniture: z.array(furniture),
  scan: z.object({ url: z.url(), unitsPerCm: z.number() }).nullable(),
})

export const createProjectSchema = z.object({ name: z.string() })
export const saveProjectSchema = z.object({ name: z.string(), plan: planSchema })
export const extractListingSchema = z.object({ imageUrl: z.url() })
export const requestGenerationSchema = z.object({
  projectId: z.uuid(),
  imageUrls: z.array(z.url()).min(1).max(4),
})
