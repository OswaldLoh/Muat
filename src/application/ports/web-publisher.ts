import type { Plan } from '@/domain/plan/plan'
import type { ProjectKind } from '@/domain/project/project'
import type { UploadTarget } from './file-storage'

export type PublishFileSpec = { contentType: string; size: number }
export type PublishTarget = { upload: UploadTarget; url: string }
export type SharedRoom = { name: string; plan: Plan; updatedAt: string }

/** The web version of Muat, reached over HTTPS: where a desktop room is published so a link and QR code work for anyone. */
export interface WebPublisher {
  /** Address the share link is built from, e.g. https://muat3d.vercel.app */
  readonly webUrl: string
  /** Asks the web version for one upload target per file. */
  prepare(files: PublishFileSpec[]): Promise<PublishTarget[]>
  /** Uploads the bytes straight to the target. */
  put(target: PublishTarget, bytes: Uint8Array, contentType: string): Promise<void>
  /**
   * Creates the read-only shared room and returns its token. With the `token` of a room shared before, that
   * room is updated in place, so the link and QR code never change; an unknown token creates a new room.
   */
  /** Signs in to a Muat web account; the token is what later calls present. Throws UnauthorizedError when refused. */
  signIn(input: { email: string; password: string }): Promise<{ token: string; email: string; name: string }>
  finish(input: { name: string; kind: ProjectKind; plan: Plan; token?: string }): Promise<{ shareToken: string }>
  /** Reads a room shared from the web version, or null when the link is unknown. */
  getShared(token: string): Promise<SharedRoom | null>
}
