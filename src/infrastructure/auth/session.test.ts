import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSessionToken, isAdminEmail, readSessionToken, SESSION_MAX_AGE_SECONDS } from './session'

const saved = { secret: process.env.AUTH_SECRET, admins: process.env.ADMIN_EMAILS }
beforeEach(() => {
  process.env.AUTH_SECRET = 'a-test-secret-of-sufficient-length'
})
afterEach(() => {
  if (saved.secret === undefined) delete process.env.AUTH_SECRET
  else process.env.AUTH_SECRET = saved.secret
  if (saved.admins === undefined) delete process.env.ADMIN_EMAILS
  else process.env.ADMIN_EMAILS = saved.admins
})

const USER = '0b9f6f3e-4c1a-4a43-9d55-1f6a2b7c9e10'

describe('session tokens', () => {
  it('round-trips the user and admin flag', async () => {
    expect(await readSessionToken(await createSessionToken({ userId: USER, admin: false }))).toEqual({ userId: USER, admin: false })
    expect(await readSessionToken(await createSessionToken({ userId: USER, admin: true }))).toEqual({ userId: USER, admin: true })
  })

  it('rejects missing, malformed and tampered tokens', async () => {
    const token = await createSessionToken({ userId: USER, admin: false })
    expect(await readSessionToken(undefined)).toBeNull()
    expect(await readSessionToken('demo-aina')).toBeNull()
    expect(await readSessionToken(token.replace('.u.', '.a.'))).toBeNull() // cannot promote itself to admin
    expect(await readSessionToken(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0'))).toBeNull()
  })

  it('rejects a token signed with another secret', async () => {
    const token = await createSessionToken({ userId: USER, admin: false })
    process.env.AUTH_SECRET = 'a-different-secret-of-sufficient-length'
    expect(await readSessionToken(token)).toBeNull()
  })

  it('expires after the session lifetime', async () => {
    const issued = Date.parse('2026-12-01T00:00:00Z')
    const token = await createSessionToken({ userId: USER, admin: false }, issued)
    expect(await readSessionToken(token, issued + (SESSION_MAX_AGE_SECONDS - 60) * 1000)).not.toBeNull()
    expect(await readSessionToken(token, issued + (SESSION_MAX_AGE_SECONDS + 60) * 1000)).toBeNull()
  })

  it('refuses to sign without a secret in production', async () => {
    delete process.env.AUTH_SECRET
    const env = process.env as Record<string, string | undefined>
    const mode = env.NODE_ENV
    env.NODE_ENV = 'production'
    try {
      await expect(createSessionToken({ userId: USER, admin: false })).rejects.toThrow('AUTH_SECRET')
    } finally {
      env.NODE_ENV = mode
    }
  })
})

describe('administrators', () => {
  it('come from ADMIN_EMAILS only', () => {
    delete process.env.ADMIN_EMAILS
    expect(isAdminEmail('aina@muat.my')).toBe(false)
    process.env.ADMIN_EMAILS = 'Boss@Muat.my, aina@muat.my'
    expect(isAdminEmail('boss@muat.my')).toBe(true)
    expect(isAdminEmail(' AINA@muat.my ')).toBe(true)
    expect(isAdminEmail('other@muat.my')).toBe(false)
  })
})
