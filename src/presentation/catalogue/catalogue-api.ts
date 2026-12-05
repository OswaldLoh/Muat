import type { PresetCategory } from '@/domain/furniture/preset'
import type { Dimensions } from '@/domain/shared/dimensions'
import { ApiError } from '../editor/api'

export type PresetDto = {
  id: string
  name: string
  category: PresetCategory
  dims: Dimensions
  modelUrl: string | null
  sourceImageUrl: string | null
  sellerUrl: string | null
  priceRM: number | null
  /** Required for the "Other" category. */
  remark: string | null
  createdAt: string
}

export type CategoryDto = {
  id: string
  name: string
  /** Live catalogue items filed under this category. */
  itemCount: number
  createdAt: string
  updatedAt: string
}

export type NewPresetDto = Omit<PresetDto, 'id' | 'createdAt'>

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', 0)
  }
  if (response.status === 204) return undefined as T
  const body = (await response.json().catch(() => null)) as { error?: string } | null
  if (!response.ok) throw new ApiError(body?.error ?? `Request failed (HTTP ${response.status})`, response.status)
  return body as T
}

/** Preset catalogue: listing for everyone, adding and removing for the administrator. */
export const catalogueApi = {
  me: () => call<{ admin: boolean; name: string; email: string }>('/api/auth/me'),
  list: () => call<PresetDto[]>('/api/catalogue'),
  add: (preset: NewPresetDto) =>
    call<PresetDto>('/api/admin/catalogue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(preset) }),
  update: (id: string, preset: NewPresetDto) =>
    call<PresetDto>(`/api/admin/catalogue/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(preset) }),
  categories: () => call<CategoryDto[]>('/api/catalogue/categories'),
  addCategory: (name: string) =>
    call<CategoryDto>('/api/admin/categories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }),
  renameCategory: (id: string, name: string) =>
    call<CategoryDto>(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }),
  remove: (id: string) => call<void>(`/api/admin/catalogue/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
