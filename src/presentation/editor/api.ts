import type { MountKind, Placement, Plan } from '@/domain/plan/plan'
import type { Dimensions } from '@/domain/shared/dimensions'

/** Thin typed client for the Muat API. Every failure throws ApiError with the server's message. */

export type ProjectKind = 'room' | 'house'

export type ProjectDto = {
  id: string
  name: string
  kind: ProjectKind
  plan: Plan
  shareToken: string | null
  createdAt: string
  updatedAt: string
}

export type SharedProjectDto = { name: string; plan: Plan; updatedAt: string }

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
  priceRM: number | null
  sellerUrl: string | null
  placement: Placement
  mountKind: MountKind | null
  createdAt: string
  updatedAt: string
}

export type LibraryItemInputDto = Omit<LibraryItemDto, 'id' | 'createdAt' | 'updatedAt'>

export type ServiceStatusDto = { storage: 'supabase' | 'local'; hi3d: boolean; llm: boolean }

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

const upload = (file: File): RequestInit => {
  const form = new FormData()
  form.set('file', file)
  return { method: 'POST', body: form }
}

export const api = {
  status: () => request<ServiceStatusDto>('/api/status'),
  listProjects: () => request<ProjectDto[]>('/api/projects'),
  createProject: (name: string, kind: ProjectKind = 'room') => request<ProjectDto>('/api/projects', json('POST', { name, kind })),
  deleteProject: (id: string) => request<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getProject: (id: string) => request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}`),
  saveProject: (id: string, name: string, plan: Plan, keepalive = false) =>
    request<ProjectDto>(`/api/projects/${encodeURIComponent(id)}`, { ...json('PUT', { name, plan }), keepalive }),
  shareProject: (id: string) =>
    request<{ shareToken: string }>(`/api/projects/${encodeURIComponent(id)}/share`, { method: 'POST' }),
  getShared: (token: string) => request<SharedProjectDto>(`/api/shared/${encodeURIComponent(token)}`),
  uploadImage: (file: File) => request<{ url: string }>('/api/uploads', upload(file)),
  extractListing: (imageUrl: string) => request<ListingDetailsDto>('/api/listings/extract', json('POST', { imageUrl })),
  requestGeneration: (projectId: string, imageUrls: string[]) =>
    request<GenerationJobDto>('/api/generations', json('POST', { projectId, imageUrls })),
  getGeneration: (id: string) => request<GenerationJobDto>(`/api/generations/${encodeURIComponent(id)}`),
  uploadModel: (file: File) => request<{ modelUrl: string; nativeSize: Dimensions }>('/api/models', upload(file)),
  listLibrary: () => request<LibraryItemDto[]>('/api/library'),
  saveLibraryItem: (id: string, item: LibraryItemInputDto) =>
    request<LibraryItemDto>(`/api/library/${encodeURIComponent(id)}`, json('PUT', item)),
  deleteLibraryItem: (id: string) => request<void>(`/api/library/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  login: (email: string, password: string) => request<{ ok: true }>('/api/auth/login', json('POST', { email, password })),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
}
