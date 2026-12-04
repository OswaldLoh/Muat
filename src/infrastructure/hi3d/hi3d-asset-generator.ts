import 'server-only'
import { ServiceUnavailableError } from '@/application/errors'
import type { AssetGenerationStatus, AssetGenerator } from '@/application/ports/asset-generator'
import type { StoredFile } from '@/application/ports/file-storage'

/** Official Hi3D API (docs.hi3d.ai): AK/SK → bearer token, multipart submit, poll query-task. */
const BASE_URL = 'https://api.hitem3d.ai'

type Envelope<T> = { code?: number | string; data?: T; msg?: string; message?: string }
type TokenData = { accessToken?: string }
type SubmitData = { task_id?: string }
type QueryData = { task_id?: string; state?: 'created' | 'queueing' | 'processing' | 'success' | 'failed' | string; url?: string }

const ok = (e: Envelope<unknown>) => String(e.code) === '200'
const message = (e: Envelope<unknown>) => e.msg ?? e.message ?? `code ${e.code}`

/** Reads back a stored image (the API takes the image as a file upload, not a URL). */
export type ImageLoader = (url: string) => Promise<StoredFile>

/** Model, resolution and PBR sent with every task. Cost in credits (1 credit = US$0.02). */
export type Hi3DQuality = { model: string; resolution: string; pbr: boolean; faces: number }

/** Default: the cheapest textured + PBR option (25 credits). v3.0 2048quality is 45, 2048master 145. */
// Face count does not change the price; the API minimum keeps models light enough for the browser.
export const DEFAULT_HI3D_QUALITY: Hi3DQuality = { model: 'hitem3dv2.1', resolution: '1536fast', pbr: true, faces: 100_000 }

/** Resolutions each model accepts (docs.hi3d.ai create-task). */
const RESOLUTIONS: Record<string, readonly string[]> = {
  'hitem3dv1.5': ['512', '1024', '1536', '1536pro'],
  'hitem3dv2.0': ['1536', '1536pro'],
  'hitem3dv2.1': ['1536fast', '1536pro'],
  'hi3dv3.0': ['2048quality', '2048master'],
}

/** Fails fast on a model/resolution pair the API would reject, instead of on the first generation. */
export function hi3dQuality(input: { model?: string; resolution?: string; pbr?: string; faces?: string }): Hi3DQuality {
  const model = input.model ?? DEFAULT_HI3D_QUALITY.model
  const allowed = RESOLUTIONS[model]
  if (!allowed) throw new Error(`HI3D_MODEL must be one of ${Object.keys(RESOLUTIONS).join(', ')}; got ${model}`)
  const resolution = input.resolution ?? (model === DEFAULT_HI3D_QUALITY.model ? DEFAULT_HI3D_QUALITY.resolution : allowed[0])
  if (!allowed.includes(resolution)) throw new Error(`HI3D_RESOLUTION for ${model} must be one of ${allowed.join(', ')}; got ${resolution}`)
  // v1.5 has no PBR.
  const pbr = model !== 'hitem3dv1.5' && input.pbr !== '0' && input.pbr?.toLowerCase() !== 'false'
  const faces = input.faces ? Number(input.faces) : DEFAULT_HI3D_QUALITY.faces
  if (!Number.isInteger(faces) || faces < 100_000 || faces > 5_000_000) {
    throw new Error(`HI3D_FACES must be a whole number from 100000 to 5000000; got ${input.faces}`)
  }
  return { model, resolution, pbr, faces }
}

/** Plain-language reasons for Hi3D error codes (docs.hi3d.ai/en/api/api-reference/errors). */
const ERROR_MESSAGES: Record<string, string> = {
  '30010000': 'Not enough Hi3D credits. Top up at platform.hi3d.ai, then retry',
  '40010000': 'Hi3D keys are invalid. Check HI3D_ACCESS_KEY and HI3D_SECRET_KEY',
  '10031001': 'The photo is larger than 20 MB',
  '10031005': 'Hi3D only accepts PNG, JPEG or WebP photos',
  '10031010': 'The photo file is empty',
  '5001001': 'Hi3D could not generate a model from this photo (credits refunded). Try a clearer photo',
  '10000000': 'Hi3D had a system error. Try again in a moment',
}

const describeError = (e: Envelope<unknown>) => ERROR_MESSAGES[String(e.code)] ?? `Hi3D error: ${message(e)}`

const stepLabel: Record<string, string> = {
  created: 'Task created',
  queueing: 'Waiting in the Hi3D queue',
  processing: 'Building shape and texture',
}

const extensionFor = (contentType: string) => (contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg')

/**
 * Hi3D image-to-3D: geometry + texture (PBR optional), GLB output (format=2). Model and resolution
 * come from Hi3DQuality (env HI3D_MODEL / HI3D_RESOLUTION / HI3D_PBR). The result URL is
 * valid for one hour, so SyncGenerationJob downloads and stores it as soon as the task succeeds.
 */
export class Hi3DAssetGenerator implements AssetGenerator {
  private token: string | null = null

  constructor(
    private readonly accessKey: string,
    private readonly secretKey: string,
    private readonly loadImage: ImageLoader,
    private readonly quality: Hi3DQuality = DEFAULT_HI3D_QUALITY,
  ) {}

  async start(input: { imageUrls: readonly string[] }): Promise<{ externalJobId: string }> {
    const image = await this.loadImage(input.imageUrls[0])
    const body = await this.call<SubmitData>('/open-api/v1/submit-task', () => {
      const form = new FormData()
      form.set('images', new Blob([Buffer.from(image.bytes)], { type: image.contentType }), `furniture.${extensionFor(image.contentType)}`)
      form.set('request_type', '3')
      form.set('model', this.quality.model)
      form.set('resolution', this.quality.resolution)
      form.set('format', '2') // GLB
      if (this.quality.model !== 'hitem3dv1.5') form.set('pbr', this.quality.pbr ? '1' : '0')
      form.set('face', String(this.quality.faces))
      form.set('rmbg', '1')
      return { method: 'POST', body: form }
    })
    if (!ok(body)) throw new ServiceUnavailableError(describeError(body))
    if (!body.data?.task_id) throw new ServiceUnavailableError('Hi3D did not return a task id')
    return { externalJobId: body.data.task_id }
  }

  async status(externalJobId: string): Promise<AssetGenerationStatus> {
    const body = await this.call<QueryData>(`/open-api/v1/query-task?task_id=${encodeURIComponent(externalJobId)}`, () => ({ method: 'GET' }))
    // code 200 only means the query worked; the task's outcome is in data.state.
    if (!ok(body)) return { state: 'failed', reason: describeError(body) }
    const state = body.data?.state
    if (state === 'success') {
      if (!body.data?.url) return { state: 'failed', reason: 'Hi3D finished without a model file' }
      return { state: 'ready', modelUrl: body.data.url }
    }
    if (state === 'failed') return { state: 'failed', reason: 'Hi3D could not generate a model from this image' }
    return { state: 'pending', step: stepLabel[state ?? ''] ?? 'Building the 3D model' }
  }

  /** Calls the API with a bearer token; on an auth failure it fetches a fresh token and retries once. */
  private async call<T>(path: string, init: () => RequestInit, retried = false): Promise<Envelope<T>> {
    const token = await this.accessToken()
    const req = init()
    const response = await fetch(`${BASE_URL}${path}`, { ...req, headers: { Authorization: `Bearer ${token}` } })
    const body = (await response.json().catch(() => ({}))) as Envelope<T>
    const authFailed = response.status === 401 || response.status === 403 || String(body.code).startsWith('4001')
    if (authFailed && !retried) {
      this.token = null
      return this.call(path, init, true)
    }
    if (authFailed) throw new ServiceUnavailableError(ERROR_MESSAGES['40010000'])
    if (!response.ok && !body.code) throw new ServiceUnavailableError(`Hi3D request failed (HTTP ${response.status})`)
    return body
  }

  private async accessToken(): Promise<string> {
    if (this.token) return this.token
    const basic = Buffer.from(`${this.accessKey}:${this.secretKey}`).toString('base64')
    const response = await fetch(`${BASE_URL}/open-api/v1/auth/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
    })
    const body = (await response.json().catch(() => ({}))) as Envelope<TokenData>
    if (!ok(body) || !body.data?.accessToken) {
      throw new ServiceUnavailableError(String(body.code) === '40010000' || response.status === 401 ? ERROR_MESSAGES['40010000'] : `Hi3D sign-in failed: ${message(body)}`)
    }
    this.token = body.data.accessToken
    return this.token
  }
}

/** Used when no Hi3D keys are configured: the UI falls back to uploading a GLB from Hi3D Agent. */
export class UnavailableAssetGenerator implements AssetGenerator {
  async start(): Promise<{ externalJobId: string }> {
    throw new ServiceUnavailableError(
      'Hi3D API is not configured (set HI3D_ACCESS_KEY and HI3D_SECRET_KEY). Upload the GLB you generated in Hi3D Agent instead.',
    )
  }

  async status(): Promise<AssetGenerationStatus> {
    return { state: 'failed', reason: 'Hi3D API is not configured' }
  }
}
