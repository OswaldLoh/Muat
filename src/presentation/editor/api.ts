import type { Plan } from '@/domain/plan/plan'
import type { Dimensions } from '@/domain/shared/dimensions'

/** Thin typed client for the Muat API. Every failure throws ApiError with the server's message. */

export type ProjectKind = 'room' | 'house'

export type ProjectDto = {
  id: string
  name: string
  kind: ProjectKind
  plan: Plan
  shareToken: string | null
  /** Preset rooms/houses only (administrators open these in the planner). */
  isPreset?: boolean
  description?: string | null
  /** Null while a preset is a draft. */
  publishedAt?: string | null
  createdAt: string
  updatedAt: string
}

export type SharedProjectDto = { name: string; plan: Plan; updatedAt: string }

export type PresetProjectDto = ProjectDto & { isPreset: true; description: string | null }

/** What Add furniture's Save and the item editor send for an item of "My furniture". */
export type LibraryItemInput = {
  name: string
  dims: Dimensions
  priceRM: number | null
  sourceImageUrl: string | null
  modelUrl: string | null
  sellerUrl?: string | null
  category?: string | null
  remark?: string | null
  generationJobId?: string | null
}

/** The signed-in user, as /api/auth/me returns it. */
export type CurrentUserDto = { id: string; name: string; email: string; role: 'user' | 'admin'; admin: boolean }

export type ListingDetailsDto = {
  name: string | null
  priceRM: number | null
  sellerName: string | null
  dims: { w: number | null; d: number | null; h: number | null }
}

export type GenerationJobDto =
  | { id: string; status: 'pending'; step: string | null }
  | { id: string; status: 'ready'; modelUrl: string; nativeSize: Dimensions }
  | { id: string; status: 'failed'; reason: string }

export type LibraryItemDto = {
  id: string
  name: string
  dims: Dimensions
  modelUrl: string | null
  sourceImageUrl: string | null
  sellerUrl: string | null
  category: string | null
  remark: string | null
  priceRM: number | null
  generationJobId: string | null
  usedIn: string | null
  usedAt: { projectId: string; furnitureId: string } | null
  createdAt: string
}

export type ServiceStatusDto = { storage: 'supabase' | 'local'; hi3d: boolean; llm: boolean; imageGen: boolean }

/** Images drawn from a text description; the chosen one goes to Hi3D like an uploaded photo. */
export type ConceptDto = {
  id: string
  name: string
  dims: { w: number | null; d: number | null; h: number | null }
  imageUrls: string[]
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', 0)
  }
  if (response.status === 204) return undefined as T
  // Session missing or expired: back to sign-in, then return here. Not for the login call itself,
  // where 401 means a wrong password and the form shows the message.
  if (response.status === 401 && url !== '/api/auth/login' && typeof window !== 'undefined') {
    const login = new URL('/login', window.location.origin)
    login.searchParams.set('next', window.location.pathname + window.location.search)
    window.location.assign(login)
  }
  const body = (await response.json().catch(() => null)) as { error?: string } | null
  if (!response.ok) throw new ApiError(body?.error ?? `Request failed (HTTP ${response.status})`, response.status)
  return body as T
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

/** Where the server tells the browser to send a file: PUT the raw bytes there. */
type UploadTarget = { url: string; headers: Record<string, string> }

/**
 * Sends a file straight to storage (Supabase, or the local dev route), never through an API
 * route: Vercel refuses request bodies over 4.5 MB with HTTP 413.
 */
async function putFile(target: UploadTarget, file: Blob): Promise<void> {
  let response: Response
  try {
    response = await fetch(target.url, { method: 'PUT', headers: target.headers, body: file })
  } catch {
    throw new ApiError('The upload did not finish. Check your connection and try again.', 0)
  }
  if (response.ok) return
  const body = (await response.json().catch(() => null)) as { message?: string; error?: string; statusCode?: string } | null
  const message = body?.message ?? body?.error
  // Supabase reports a file over the bucket or project limit as 413, sometimes only in the body.
  if (response.status === 413 || body?.statusCode === '413' || /maximum allowed size/i.test(message ?? '')) {
    throw new ApiError('The file is larger than storage accepts.', 413)
  }
  throw new ApiError(message ?? `Upload failed (HTTP ${response.status})`, response.status)
}

async function uploadImage(file: File): Promise<{ url: string }> {
  const { upload, url } = await request<{ upload: UploadTarget; url: string }>(
    '/api/uploads',
    json('POST', { contentType: file.type, size: file.size }),
  )
  await putFile(upload, file)
  return { url }
}

async function uploadModel(file: File): Promise<{ modelUrl: string; nativeSize: Dimensions }> {
  const { path, upload } = await request<{ path: string; upload: UploadTarget }>(
    '/api/models/uploads',
    json('POST', { size: file.size }),
  )
  await putFile(upload, file)
  return request<{ modelUrl: string; nativeSize: Dimensions }>('/api/models', json('POST', { path }))
}

export const api = {
  status: () => request<ServiceStatusDto>('/api/status'),
  listProjects: () => request<ProjectDto[]>('/api/projects'),
  listFurniture: () => request<LibraryItemDto[]>('/api/furniture'),
  createProject: (name: string, kind: ProjectKind = 'room') => request<ProjectDto>('/api/projects', json('POST', { name, kind })),
  deleteProject: (id: string) => request<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getProject: (id: string) => request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}`),
  saveProject: (id: string, name: string, plan: Plan, keepalive = false) =>
    request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}`, { ...json('PUT', { name, plan }), keepalive }),
  shareProject: (id: string) =>
    request<{ shareToken: string }>(`/api/projects/${encodeURIComponent(id)}/share`, { method: 'POST' }),
  getShared: (token: string) => request<SharedProjectDto>(`/api/shared/${encodeURIComponent(token)}`),
  uploadImage,
  extractListing: (imageUrl: string) => request<ListingDetailsDto>('/api/listings/extract', json('POST', { imageUrl })),
  /** projectId null: an item made outside any room (Add furniture). */
  requestGeneration: (projectId: string | null, imageUrls: string[]) =>
    request<GenerationJobDto>('/api/generations', json('POST', { projectId, imageUrls })),
  getGeneration: (id: string) => request<GenerationJobDto>(`/api/generations/${encodeURIComponent(id)}`),
  uploadModel,
  generateConcept: (prompt: string) => request<ConceptDto>('/api/concepts', json('POST', { prompt })),
  addLibraryItem: (item: LibraryItemInput) => request<LibraryItemDto>('/api/furniture', json('POST', item)),
  getLibraryItem: (id: string) => request<LibraryItemDto>(`/api/furniture/${encodeURIComponent(id)}`),
  updateLibraryItem: (id: string, item: LibraryItemInput) =>
    request<LibraryItemDto>(`/api/furniture/${encodeURIComponent(id)}`, json('PATCH', item)),
  listSuggested: () => request<PresetProjectDto[]>('/api/suggested'),
  listPresetRooms: () => request<PresetProjectDto[]>('/api/catalogue/rooms'),
  listPresetHouses: () => request<PresetProjectDto[]>('/api/catalogue/houses'),
  clonePreset: (presetId: string) => request<ProjectDto>(`/api/suggested/${encodeURIComponent(presetId)}/clone`, { method: 'POST' }),
  savePresetProject: (input: { id?: string; name: string; kind: ProjectKind; description: string | null; plan: Plan; publish?: boolean }) => {
    const { id, ...body } = input
    return request<PresetProjectDto>(
      id ? `/api/admin/preset-projects/${encodeURIComponent(id)}` : '/api/admin/preset-projects',
      json(id ? 'PATCH' : 'POST', body),
    )
  },
  setPresetPublished: (id: string, published: boolean) =>
    request<void>(`/api/admin/preset-projects/${encodeURIComponent(id)}/publish`, json('PUT', { published })),
  deletePresetProject: (id: string) =>
    request<void>(`/api/admin/preset-projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  login: (email: string, password: string) => request<{ ok: true }>('/api/auth/login', json('POST', { email, password })),
  signUp: (input: { name: string; email: string; password: string }) => request<{ ok: true }>('/api/auth/signup', json('POST', input)),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<CurrentUserDto>('/api/auth/me'),
}
