import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { ServiceUnavailableError, UnauthorizedError } from '@/application/errors'

/** The web version accepts rooms from desktop apps only with the key set in PUBLISH_KEY (on the host) and in the app's Settings. */
export function requirePublishKey(request: Request): void {
  const expected = process.env.PUBLISH_KEY?.trim()
  if (!expected) throw new ServiceUnavailableError('Publishing from the desktop app is not enabled on this server')
  const given = Buffer.from(request.headers.get('x-muat-publish-key') ?? '')
  const want = Buffer.from(expected)
  if (given.length !== want.length || !timingSafeEqual(given, want)) throw new UnauthorizedError('Wrong web share key')
}
