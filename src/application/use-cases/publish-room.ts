import { NotFoundError, ValidationError } from '@/domain/shared/errors'
import type { Plan } from '@/domain/plan/plan'
import { assertValidPlan } from '@/domain/plan/plan-operations'
import { newProject, renameProject, replacePlan, shareProject, type ProjectKind } from '@/domain/project/project'
import type { FileStorage, UploadTarget } from '../ports/file-storage'
import type { ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'
import { MAX_IMAGE_BYTES } from './upload-image'

const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const GLB_TYPE = 'model/gltf-binary'
const MAX_PUBLISHED_MODEL_BYTES = 50 * 1024 * 1024
const MAX_FILES = 60

/**
 * Receives a room published from the desktop app. Files go straight to storage through the targets
 * `prepare` hands out (the app server never sees them), then `finish` stores the plan under a new
 * share token. Only addresses `prepare` could have produced are accepted inside the plan.
 */
export class PublishRoom {
  constructor(
    private readonly storage: FileStorage,
    private readonly projects: ProjectRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async prepare(input: { files: { contentType: string; size: number }[] }): Promise<{ upload: UploadTarget; url: string }[]> {
    if (input.files.length > MAX_FILES) throw new ValidationError(`At most ${MAX_FILES} files per room`)
    return Promise.all(
      input.files.map(file => {
        const isModel = file.contentType === GLB_TYPE
        const ext = isModel ? 'glb' : IMAGE_EXT[file.contentType]
        if (!ext) throw new ValidationError(`Unsupported file type ${file.contentType || 'unknown'}`)
        const max = isModel ? MAX_PUBLISHED_MODEL_BYTES : MAX_IMAGE_BYTES
        if (!Number.isFinite(file.size) || file.size <= 0 || file.size > max) throw new ValidationError('A file is empty or too large')
        return this.storage.createUploadTarget({
          bucket: isModel ? 'models' : 'uploads',
          path: `published/${this.ids.next()}.${ext}`,
          contentType: file.contentType,
          maxBytes: max,
        })
      }),
    )
  }

  async finish(input: { ownerId: string; name: string; kind: ProjectKind; plan: Plan; token?: string }): Promise<{ shareToken: string }> {
    const plan = assertValidPlan(input.plan)
    for (const f of plan.furniture) {
      for (const url of [f.modelUrl, f.sourceImageUrl]) {
        if (url !== null && !this.storage.owns(url)) throw new ValidationError(`${f.name} points at a file that was not uploaded with this room`)
      }
    }
    const now = this.clock.now()
    if (input.token) {
      // Same link, newer room. A link whose room is gone falls through and gets a new one.
      const existing = await this.projects.getByShareToken(input.token).catch(error => {
        if (error instanceof NotFoundError) return null
        throw error
      })
      // Only the account that published a room may update it; anyone else's token is ignored and a new room is made.
      if (existing && existing.ownerId === input.ownerId) {
        await this.projects.save(replacePlan(renameProject(existing, input.name, now), plan, now))
        return { shareToken: input.token }
      }
    }
    const created = newProject({ id: this.ids.next(), name: input.name, kind: input.kind, ownerId: input.ownerId, now })
    const project = shareProject(replacePlan(created, plan, now), this.ids.next(), now)
    await this.projects.save(project)
    return { shareToken: project.shareToken! }
  }
}
