/** One turn of a MuatImagine conversation. */
export type ChatMessage = { role: 'user' | 'assistant'; content: string }

/** Longest single message a user may send. */
export const MAX_MESSAGE_CHARS = 2000

/** Most recent messages sent to the model; older turns are dropped to bound cost. */
export const MAX_HISTORY_MESSAGES = 40

export type ImagineDims = { w: number; d: number; h: number }

/**
 * A step of the text-to-3D workflow that MuatImagine started on its own during a reply: drawing
 * the design, the images offered to choose from, or Hi3D building the chosen one.
 */
export type ImagineWorkflow =
  | { kind: 'drawing'; name: string; dims: ImagineDims }
  | { kind: 'images'; name: string; dims: ImagineDims; imageUrls: string[] }
  | { kind: 'drawFailed'; name: string; message: string }
  | { kind: 'building'; name: string; dims: ImagineDims; imageUrl: string; option: number; jobId: string }
  | { kind: 'buildFailed'; name: string; message: string }

/** The images the shopper is currently choosing from, sent back so "the second one" can be built. */
export type ImagineOffer = { name: string; dims: ImagineDims; imageUrls: string[] }
