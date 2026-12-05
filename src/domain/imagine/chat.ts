/** One turn of a MuatImagine conversation. */
export type ChatMessage = { role: 'user' | 'assistant'; content: string }

/** Longest single message a user may send. */
export const MAX_MESSAGE_CHARS = 2000

/** Most recent messages sent to the model; older turns are dropped to bound cost. */
export const MAX_HISTORY_MESSAGES = 40
