import { describe, expect, it } from 'vitest'
import type { FileStorage } from '../ports/file-storage'
import type { ProjectRepository } from '../ports/project-repository'
import type { PublishFileSpec, PublishTarget, SharedRoom, WebPublisher } from '../ports/web-publisher'
import { newProject, replacePlan, type Project } from '@/domain/project/project'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'
import { item, roomWithDoor } from '@/test/fixtures'
import { PublishRoom } from './publish-room'
import { GetSharedRoom, ShareToWeb } from './share-to-web'

const now = new Date('2026-12-05T10:00:00Z')

function makeProject(modelUrl: string | null, image: string | null): Project {
  const plan = { ...roomWithDoor(), furniture: [item('clock', { at: { x: 200, y: 2 }, modelUrl, sourceImageUrl: image, placement: 'wall', mountKind: 'clock', elevation: 165 })] }
  return replacePlan(newProject({ id: 'p1', name: 'Living room', ownerId: 'u1', now }), plan, now)
}

class Projects implements ProjectRepository {
  saved = new Map<string, Project>()
  constructor(seed: Project[] = []) {
    seed.forEach(p => this.saved.set(p.id, p))
  }
  async get(id: string) {
    const p = this.saved.get(id)
    if (!p) throw new NotFoundError('no project')
    return p
  }
  async getByShareToken(token: string) {
    const p = [...this.saved.values()].find(x => x.shareToken === token)
    if (!p) throw new NotFoundError('no share')
    return p
  }
  async list() {
    return [...this.saved.values()]
  }
  async save(p: Project) {
    this.saved.set(p.id, p)
  }
  async delete(id: string) {
    this.saved.delete(id)
  }
}

const localStorage: FileStorage = {
  upload: async () => ({ url: '' }),
  read: async url => ({ bytes: new Uint8Array([1, 2, 3]), contentType: url.endsWith('.glb') ? 'model/gltf-binary' : 'image/jpeg' }),
  createUploadTarget: async () => {
    throw new Error('unused')
  },
  readObject: async () => {
    throw new Error('unused')
  },
  remove: async () => {},
  owns: url => url.startsWith('/api/files/'),
}

describe('ShareToWeb', () => {
  it('uploads local files once, swaps their URLs and returns a web link', async () => {
    const puts: string[] = []
    const finished: { plan: { furniture: { modelUrl: string | null; sourceImageUrl: string | null; placement?: string }[] } }[] = []
    const web: WebPublisher = {
      webUrl: 'https://muat3d.vercel.app',
      prepare: async (files: PublishFileSpec[]): Promise<PublishTarget[]> =>
        files.map((f, i) => ({ upload: { url: `https://signed/${i}`, headers: {} }, url: `https://cdn/${f.contentType === 'model/gltf-binary' ? 'm' : 'i'}${i}` })),
      put: async target => void puts.push(target.url),
      finish: async input => {
        finished.push(input as never)
        return { shareToken: 'tok-12345678' }
      },
      getShared: async () => null,
      signIn: async () => ({ token: 't', email: 'a@b.co', name: 'A' }),
    }
    const projects = new Projects([makeProject('/api/files/models/a.glb', '/api/files/uploads/a.jpg')])
    const share = new ShareToWeb(projects, localStorage, web)
    const result = await share.execute({ id: 'p1', ownerId: 'u1' })
    expect(result).toEqual({ shareToken: 'tok-12345678', shareUrl: 'https://muat3d.vercel.app/shared/tok-12345678' })
    expect(puts).toHaveLength(2)
    const f = finished[0].plan.furniture[0]
    expect(f.modelUrl).toMatch(/^https:\/\/cdn\//)
    expect(f.sourceImageUrl).toMatch(/^https:\/\/cdn\//)
    expect(f.placement).toBe('wall')
    await share.execute({ id: 'p1', ownerId: 'u1' })
    expect(puts).toHaveLength(2) // second share reuses the published files
    expect(finished).toHaveLength(2)
    expect((finished[0] as { token?: string }).token).toBeUndefined()
    expect((finished[1] as { token?: string }).token).toBe('tok-12345678') // same room updated, same link
    expect((await projects.get('p1')).shareToken).toBe('tok-12345678')
  })

  it('drops a file it cannot publish rather than leaking a local path', async () => {
    const finished: { plan: { furniture: { modelUrl: string | null }[] } }[] = []
    const web: WebPublisher = {
      webUrl: 'https://muat3d.vercel.app',
      prepare: async () => [],
      put: async () => {},
      finish: async input => {
        finished.push(input as never)
        return { shareToken: 'tok-12345678' }
      },
      getShared: async () => null,
      signIn: async () => ({ token: 't', email: 'a@b.co', name: 'A' }),
    }
    await new ShareToWeb(new Projects([makeProject(null, null)]), localStorage, web).execute({ id: 'p1', ownerId: 'u1' })
    expect(finished[0].plan.furniture[0].modelUrl).toBeNull()
  })
})

describe('GetSharedRoom', () => {
  const remote: SharedRoom = { name: 'From web', plan: roomWithDoor(), updatedAt: now.toISOString() }
  const web = { getShared: async (t: string) => (t === 'webtoken1' ? remote : null) } as WebPublisher
  it('prefers a local share, then falls back to the web version', async () => {
    const local = { ...makeProject(null, null), shareToken: 'localtoken' }
    const rooms = new GetSharedRoom(new Projects([local]), web)
    expect((await rooms.execute({ shareToken: 'localtoken' })).name).toBe('Living room')
    expect((await rooms.execute({ shareToken: 'webtoken1' })).name).toBe('From web')
    await expect(rooms.execute({ shareToken: 'unknown12' })).rejects.toBeInstanceOf(NotFoundError)
  })
  it('does not ask the web version without one configured, or for odd tokens', async () => {
    await expect(new GetSharedRoom(new Projects(), null).execute({ shareToken: 'webtoken1' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(new GetSharedRoom(new Projects(), web).execute({ shareToken: '../etc' })).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('PublishRoom (web side)', () => {
  const storage: FileStorage = {
    ...localStorage,
    createUploadTarget: async input => ({ upload: { url: `https://signed/${input.path}`, headers: {} }, url: `https://storage/${input.bucket}/${input.path}` }),
    owns: url => url.startsWith('https://storage/'),
  }
  const ids = (() => {
    let n = 0
    return { next: () => `id-${++n}` }
  })()

  it('hands out targets and rejects bad file types and sizes', async () => {
    const publish = new PublishRoom(storage, new Projects(), ids, { now: () => now })
    const targets = await publish.prepare({ files: [{ contentType: 'model/gltf-binary', size: 100 }, { contentType: 'image/png', size: 100 }] })
    expect(targets[0].url).toMatch(/models\/published\/.+\.glb$/)
    expect(targets[1].url).toMatch(/uploads\/published\/.+\.png$/)
    await expect(publish.prepare({ files: [{ contentType: 'text/html', size: 10 }] })).rejects.toBeInstanceOf(ValidationError)
    await expect(publish.prepare({ files: [{ contentType: 'image/png', size: 11 * 1024 * 1024 }] })).rejects.toBeInstanceOf(ValidationError)
  })

  it('stores a shared room and refuses files from elsewhere', async () => {
    const projects = new Projects()
    const publish = new PublishRoom(storage, projects, ids, { now: () => now })
    const good = makeProject('https://storage/models/published/a.glb', 'https://storage/uploads/published/a.jpg')
    const { shareToken } = await publish.finish({ ownerId: 'u1', name: good.name, kind: good.kind, plan: good.plan })
    expect((await projects.getByShareToken(shareToken)).plan.furniture[0].placement).toBe('wall')
    const bad = makeProject('https://evil.example/x.glb', null)
    await expect(publish.finish({ ownerId: 'u1', name: 'x', kind: 'room', plan: bad.plan })).rejects.toBeInstanceOf(ValidationError)
  })

  it('updates the same shared room when given its token, and makes a new one for an unknown token', async () => {
    const projects = new Projects()
    const publish = new PublishRoom(storage, projects, ids, { now: () => now })
    const v1 = makeProject(null, null)
    const { shareToken } = await publish.finish({ ownerId: 'u1', name: 'Room', kind: 'room', plan: v1.plan })
    const v2 = { ...v1.plan, furniture: [] }
    const again = await publish.finish({ ownerId: 'u1', name: 'Renamed', kind: 'room', plan: v2, token: shareToken })
    expect(again.shareToken).toBe(shareToken)
    expect(projects.saved.size).toBe(1)
    const shared = await projects.getByShareToken(shareToken)
    expect(shared.name).toBe('Renamed')
    expect(shared.plan.furniture).toHaveLength(0)
    const other = await publish.finish({ ownerId: 'u1', name: 'Room', kind: 'room', plan: v1.plan, token: 'gone-token-12' })
    expect(other.shareToken).not.toBe('gone-token-12')
    expect(projects.saved.size).toBe(2)
  })

  it('does not update a room another account published, even with its token', async () => {
    const projects = new Projects()
    const publish = new PublishRoom(storage, projects, ids, { now: () => now })
    const v1 = makeProject(null, null)
    const { shareToken } = await publish.finish({ ownerId: 'u1', name: 'Mine', kind: 'room', plan: v1.plan })
    const hijack = await publish.finish({ ownerId: 'u2', name: 'Theirs', kind: 'room', plan: v1.plan, token: shareToken })
    expect(hijack.shareToken).not.toBe(shareToken)
    expect((await projects.getByShareToken(shareToken)).name).toBe('Mine')
    expect((await projects.getByShareToken(hijack.shareToken)).ownerId).toBe('u2')
  })
})
