import { NotFoundError, ValidationError } from '@/domain/shared/errors'
import type { Furniture, Plan } from '@/domain/plan/plan'
import type { FileStorage } from '../ports/file-storage'
import type { ProjectRepository } from '../ports/project-repository'
import type { SharedRoom, WebPublisher } from '../ports/web-publisher'
import { getOwnedProject } from './projects'

/**
 * Desktop sharing: a room lives only on this computer, so pressing Share publishes a read-only
 * copy, with the photos and 3D models it uses, to the web version. Nothing leaves the device before this.
 */
export class ShareToWeb {
  /** Files already published by this app run, so re-sharing does not upload the same model twice. */
  private readonly published = new Map<string, string>()

  constructor(
    private readonly projects: ProjectRepository,
    private readonly storage: FileStorage,
    private readonly web: WebPublisher,
  ) {}

  async execute(input: { id: string; ownerId: string }): Promise<{ shareToken: string; shareUrl: string }> {
    const project = await getOwnedProject(this.projects, input.id, input.ownerId)
    const local = new Set<string>()
    for (const f of project.plan.furniture) for (const url of fileUrls(f)) if (!this.published.has(url)) local.add(url)

    const files = await Promise.all([...local].map(async url => ({ url, ...(await this.storage.read(url)) })))
    if (files.length > 0) {
      const targets = await this.web.prepare(files.map(f => ({ contentType: f.contentType, size: f.bytes.byteLength })))
      await Promise.all(files.map((f, i) => this.web.put(targets[i], f.bytes, f.contentType)))
      files.forEach((f, i) => this.published.set(f.url, targets[i].url))
    }

    const plan: Plan = {
      ...project.plan,
      furniture: project.plan.furniture.map(f => ({
        ...f,
        modelUrl: f.modelUrl ? (this.published.get(f.modelUrl) ?? null) : null,
        sourceImageUrl: f.sourceImageUrl ? (this.published.get(f.sourceImageUrl) ?? null) : null,
      })),
      scan: null, // a room scan is not published
    }
    // Sharing again updates the same room on the web, so the link and QR code never change.
    const { shareToken } = await this.web.finish({ name: project.name, kind: project.kind, plan, token: project.shareToken ?? undefined })
    if (shareToken !== project.shareToken) await this.projects.save({ ...project, shareToken })
    return { shareToken, shareUrl: `${this.web.webUrl}/shared/${shareToken}` }
  }
}

const fileUrls = (f: Furniture) => [f.modelUrl, f.sourceImageUrl].filter((u): u is string => Boolean(u))

/** A shared room: from this computer's own projects first, then from the web version (links made there). */
export class GetSharedRoom {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly web: WebPublisher | null,
  ) {}

  async execute(input: { shareToken: string }): Promise<SharedRoom> {
    try {
      const p = await this.projects.getByShareToken(input.shareToken)
      return { name: p.name, plan: p.plan, updatedAt: p.updatedAt.toISOString() }
    } catch (error) {
      if (!(error instanceof NotFoundError) || !this.web) throw error
    }
    if (!/^[A-Za-z0-9-]{8,80}$/.test(input.shareToken)) throw new ValidationError('That is not a Muat share link')
    const remote = await this.web.getShared(input.shareToken)
    if (!remote) throw new NotFoundError('Shared project not found')
    return remote
  }
}

/** Desktop Settings: sign in to the user's web account so shared rooms are published under it. */
export class SignInToWeb {
  constructor(private readonly web: WebPublisher) {}

  execute(input: { email: string; password: string }) {
    return this.web.signIn(input)
  }
}
