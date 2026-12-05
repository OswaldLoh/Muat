import { ValidationError } from '../shared/errors'
import type { Plan } from '../plan/plan'
import { emptyPlan } from '../plan/plan-operations'

/** A single room, or a house with several rooms; both use the same plan and editor. */
export type ProjectKind = 'room' | 'house'

export type Project = Readonly<{
  id: string
  name: string
  kind: ProjectKind
  plan: Plan
  /** Present once the owner has created a read-only share link. */
  shareToken: string | null
  /** The user whose room or house this is. Null for shared presets (and data made before accounts). */
  ownerId?: string | null
  /** Admin-curated starter template shown in the Suggested catalogue, not in "My rooms/houses". */
  isPreset?: boolean
  /** Short blurb shown under a preset's title in the catalogue; null on user projects. */
  description?: string | null
  /** When an administrator pressed Save on a preset. Null = draft: hidden from users' Suggested. */
  publishedAt?: Date | null
  createdAt: Date
  updatedAt: Date
}>

function validName(name: string): string {
  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > 120) {
    throw new ValidationError('Project name must be 1–120 characters')
  }
  return trimmed
}

export function newProject(input: { id: string; name: string; kind?: ProjectKind; now: Date; ownerId?: string | null }): Project {
  return {
    id: input.id,
    ownerId: input.ownerId ?? null,
    name: validName(input.name),
    kind: input.kind ?? 'room',
    plan: emptyPlan(),
    shareToken: null,
    createdAt: input.now,
    updatedAt: input.now,
  }
}

export const renameProject = (p: Project, name: string, now: Date): Project => ({
  ...p,
  name: validName(name),
  updatedAt: now,
})

export const replacePlan = (p: Project, plan: Plan, now: Date): Project => ({ ...p, plan, updatedAt: now })

/** Keeps an existing token so links already sent to sellers keep working. */
export const shareProject = (p: Project, token: string, now: Date): Project =>
  p.shareToken ? p : { ...p, shareToken: token, updatedAt: now }
