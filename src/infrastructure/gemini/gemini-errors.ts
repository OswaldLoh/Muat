import 'server-only'
import { ServiceUnavailableError } from '@/application/errors'
import { ValidationError } from '@/domain/shared/errors'

/** Error codes Google returns (HTTP 400) when it blocks a prompt or the image it would draw. */
const BLOCKED = new Set([
  'safety',
  'jailbreak',
  'prohibited_content',
  'blocklist',
  'recitation',
  'spii',
  'image_safety',
  'image_prohibited_content',
  'image_recitation',
  'image_other',
  'content_blocked',
])

type ErrorBody = { code?: unknown; message?: unknown; error?: { code?: unknown; message?: unknown } }

/** Turns a Google API failure into an app error the route maps to a clear HTTP answer. */
/** `fallback` is the message for failures with no more specific explanation. */
export function toAppError(error: unknown, fallback: string): Error {
  if (error instanceof ValidationError || error instanceof ServiceUnavailableError) return error
  const status = (error as { status?: unknown } | null)?.status
  const body = ((error as { error?: unknown } | null)?.error ?? {}) as ErrorBody
  const code = String(body.error?.code ?? body.code ?? '')
  return fromCode(code, typeof status === 'number' ? status : undefined, fallback)
}

export function fromCode(code: string, status: number | undefined, fallback: string): Error {
  if (BLOCKED.has(code)) {
    return new ValidationError("Google's safety filters blocked this description. Describe the item differently and try again.")
  }
  if (code === 'no_image') return new ServiceUnavailableError("Google couldn't draw this item. Try again, or describe it differently.")
  if (status === 429) return new ServiceUnavailableError('Google image generation is busy or over its quota. Try again in a minute.')
  if (status === 401 || status === 403) return new ServiceUnavailableError('The Gemini API key was refused. Check GEMINI_API_KEY.')
  console.error('[muat] Gemini request failed:', status, code)
  return new ServiceUnavailableError(fallback)
}
