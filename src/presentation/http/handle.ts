import { ZodError } from 'zod'
import { EmailTakenError } from '@/application/ports/user-repository'
import { QuotaExceededError, ServiceUnavailableError, UnauthorizedError } from '@/application/errors'
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/shared/errors'

/**
 * Runs a route handler body and maps known errors to HTTP responses.
 * Anything unexpected is logged and returned as 500.
 */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: 'Invalid request', issues: error.issues }, { status: 400 })
    }
    if (error instanceof ValidationError) return Response.json({ error: error.message }, { status: 400 })
    if (error instanceof NotFoundError) return Response.json({ error: error.message }, { status: 404 })
    if (error instanceof InvalidStateError) return Response.json({ error: error.message }, { status: 409 })
    if (error instanceof EmailTakenError) return Response.json({ error: error.message }, { status: 409 })
    if (error instanceof QuotaExceededError) return Response.json({ error: error.message }, { status: 429 })
    if (error instanceof UnauthorizedError) return Response.json({ error: error.message }, { status: 401 })
    if (error instanceof ServiceUnavailableError) return Response.json({ error: error.message }, { status: 503 })
    console.error(error)
    return Response.json({ error: 'Internal server error' }, { status: 500 })
  }
}
