import { NotFoundError } from '../shared/errors'
import type { Actor } from './user'

/**
 * Whether the actor may open a record that belongs to someone. Someone else's record is reported
 * as missing (NotFoundError), never as forbidden, so ids can't be probed. Administrators may also
 * open shared presets (records with no owner that are presets) to edit them.
 */
export function assertOwns(record: { ownerId?: string | null; isPreset?: boolean }, actor: Actor, notFound: string): void {
  if (record.ownerId && record.ownerId === actor.id) return
  if (record.isPreset && actor.role === 'admin') return
  throw new NotFoundError(notFound)
}
