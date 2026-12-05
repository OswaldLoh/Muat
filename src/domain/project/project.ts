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
  /** The account that owns this project. Null for rooms made before accounts existed (nobody can open them). */
  ownerId: string | null
  /** Present once the owner has created a read-only share link. */
  shareToken: string | null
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

export function newProject(input: { id: string; name: string; kind?: ProjectKind; ownerId: string | null; now: Date }): Project {
  return {
    id: input.id,
    name: validName(input.name),
    kind: input.kind ?? 'room',
    plan: emptyPlan(),
    ownerId: input.ownerId,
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
