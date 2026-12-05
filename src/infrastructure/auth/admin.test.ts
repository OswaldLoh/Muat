import { afterEach, describe, expect, it } from 'vitest'
import { adminToken, isAdminCredentials, isAdminToken } from './admin'
import { DEMO_ACCOUNT } from './demo-account'

const saved = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }
afterEach(() => {
  if (saved.email === undefined) delete process.env.ADMIN_EMAIL
  else process.env.ADMIN_EMAIL = saved.email
  if (saved.password === undefined) delete process.env.ADMIN_PASSWORD
  else process.env.ADMIN_PASSWORD = saved.password
})

describe('admin access (mockup)', () => {
  it('makes the demo account an administrator without any setup', async () => {
    delete process.env.ADMIN_EMAIL
    delete process.env.ADMIN_PASSWORD
    expect(isAdminCredentials(DEMO_ACCOUNT.email, DEMO_ACCOUNT.password)).toBe(true)
    expect(isAdminCredentials(DEMO_ACCOUNT.email, 'wrong')).toBe(false)
    const token = await adminToken()
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect(await isAdminToken(token)).toBe(true)
    expect(await isAdminToken('demo-aina')).toBe(false)
    expect(await isAdminToken(undefined)).toBe(false)
  })

  it('also accepts a separate administrator from env, and its token replaces the default one', async () => {
    process.env.ADMIN_EMAIL = 'Admin@Muat.my'
    process.env.ADMIN_PASSWORD = 'secret-pass'
    const before = await adminToken()
    expect(isAdminCredentials('admin@muat.my', 'secret-pass')).toBe(true)
    expect(isAdminCredentials('admin@muat.my', 'wrong')).toBe(false)
    expect(before).not.toContain('secret-pass')
    expect(await isAdminToken(before)).toBe(true)
    process.env.ADMIN_PASSWORD = 'changed'
    expect(await isAdminToken(before)).toBe(false)
  })
})
