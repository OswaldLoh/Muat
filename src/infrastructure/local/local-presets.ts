import 'server-only'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { PresetCatalogue } from '@/application/ports/preset-catalogue'
import type { Preset } from '@/domain/furniture/preset'
import { NotFoundError } from '@/domain/shared/errors'
import { LOCAL_DATA_DIR } from './local-store'

type Stored = Omit<Preset, 'createdAt'> & { createdAt: string; retiredAt?: string }

/** Development fallback: presets in one JSON file under .data/. */
export class LocalPresetCatalogue implements PresetCatalogue {
  private readonly file = path.join(LOCAL_DATA_DIR, 'presets.json')

  private async read(): Promise<Stored[]> {
    try {
      return JSON.parse(await readFile(this.file, 'utf8')) as Stored[]
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }

  private async write(items: Stored[]) {
    await mkdir(path.dirname(this.file), { recursive: true })
    await writeFile(this.file, JSON.stringify(items, null, 2))
  }

  async list(): Promise<Preset[]> {
    return (await this.read())
      .filter(p => !p.retiredAt)
      .map(p => ({ ...p, createdAt: new Date(p.createdAt) }))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
  }

  async add(p: Preset): Promise<void> {
    await this.write([...(await this.read()), { ...p, createdAt: p.createdAt.toISOString() }])
  }

  async update(p: Omit<Preset, 'createdAt'>): Promise<Preset> {
    const items = await this.read()
    const i = items.findIndex(x => x.id === p.id && !x.retiredAt)
    if (i < 0) throw new NotFoundError('Preset not found')
    items[i] = { ...p, createdAt: items[i].createdAt }
    await this.write(items)
    return { ...p, createdAt: new Date(items[i].createdAt) }
  }

  async retire(id: string): Promise<void> {
    const items = await this.read()
    const target = items.find(p => p.id === id && !p.retiredAt)
    if (!target) throw new NotFoundError('Preset not found')
    target.retiredAt = new Date().toISOString()
    await this.write(items)
  }
}
