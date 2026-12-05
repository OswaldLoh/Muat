import 'server-only'
import { ServiceUnavailableError, UnauthorizedError } from '@/application/errors'
import type { PublishFileSpec, PublishTarget, SharedRoom, WebPublisher } from '@/application/ports/web-publisher'
import type { Plan } from '@/domain/plan/plan'
import type { ProjectKind } from '@/domain/project/project'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'

/** Talks to the deployed web version over HTTPS. Only https addresses (or localhost, for tests) are accepted. */
export class HttpWebPublisher implements WebPublisher {
  readonly webUrl: string

  constructor(
    webUrl: string,
    private readonly token: string | null,
  ) {
    const url = new URL(webUrl)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if (url.protocol !== 'https:' && !local) throw new Error('MUAT_WEB_URL must be an https address')
    this.webUrl = url.origin
  }

  private requireToken(): string {
    if (!this.token) throw new ServiceUnavailableError('Sign in to your Muat web account in Settings to share rooms from the desktop app')
    return this.token
  }

  private async call<T>(path: string, init: RequestInit): Promise<T> {
    let response: Response
    try {
      response = await fetch(`${this.webUrl}${path}`, { ...init, signal: AbortSignal.timeout(60_000) })
    } catch {
      throw new ServiceUnavailableError('Could not reach the web version of Muat. Check your internet connection.')
    }
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    if (response.status === 401 && path === '/api/auth/login') throw new UnauthorizedError(body?.error ?? 'Email or password is incorrect')
    if (response.status === 401) throw new UnauthorizedError('Your web account session expired. Sign in again in Settings.')
    if (response.status === 404) throw new NotFoundError(body?.error ?? 'Not found')
    if (response.status === 400) throw new ValidationError(body?.error ?? 'The web version rejected the room')
    if (!response.ok) throw new ServiceUnavailableError(body?.error ?? `The web version answered HTTP ${response.status}`)
    return body as T
  }

  private post<T>(path: string, body: unknown): Promise<T> {
    return this.call<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.requireToken()}` },
      body: JSON.stringify(body),
    })
  }

  async signIn(input: { email: string; password: string }): Promise<{ token: string; email: string; name: string }> {
    const result = await this.call<{ token?: string; email?: string; name?: string }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (!result.token || !result.email) throw new ServiceUnavailableError('The web version returned an unexpected answer')
    return { token: result.token, email: result.email, name: result.name ?? result.email }
  }

  async prepare(files: PublishFileSpec[]): Promise<PublishTarget[]> {
    const { targets } = await this.post<{ targets: PublishTarget[] }>('/api/publish/uploads', { files })
    if (!Array.isArray(targets) || targets.length !== files.length) throw new ServiceUnavailableError('The web version returned an unexpected answer')
    return targets
  }

  async put(target: PublishTarget, bytes: Uint8Array, contentType: string): Promise<void> {
    // Storage addresses are absolute; the local-development stand-in is relative to the web address.
    const url = new URL(target.upload.url, this.webUrl)
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') throw new ValidationError('Refusing a non-https upload address')
    let response: Response
    try {
      response = await fetch(url, {
        method: 'PUT',
        headers: { ...target.upload.headers, 'Content-Type': contentType },
        body: Buffer.from(bytes),
        signal: AbortSignal.timeout(120_000),
      })
    } catch {
      throw new ServiceUnavailableError('A file did not finish uploading. Check your internet connection.')
    }
    if (!response.ok) throw new ServiceUnavailableError(`Uploading a file failed (HTTP ${response.status})`)
  }

  finish(input: { name: string; kind: ProjectKind; plan: Plan; token?: string }): Promise<{ shareToken: string }> {
    return this.post('/api/publish', input)
  }

  async getShared(token: string): Promise<SharedRoom | null> {
    try {
      return await this.call<SharedRoom>(`/api/shared/${encodeURIComponent(token)}`, { method: 'GET' })
    } catch (error) {
      if (error instanceof NotFoundError) return null
      throw error
    }
  }
}
