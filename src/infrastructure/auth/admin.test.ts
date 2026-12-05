import { afterEach, describe, expect, it } from 'vitest'
import { adminConfigured, adminToken, isAdminCredentials, isAdminToken } from './admin'

const saved = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }
afterEach(() => {
  process.env.ADMIN_EMAIL = saved.email
  process.env.ADMIN_PASSWORD = saved.password
  if (saved.email === undefined) delete process.env.ADMIN_EMAIL
  if (saved.password === undefined) delete process.env.ADMIN_PASSWORD
})

describe('admin access', () => {
  it('has no administrator unless both env vars are set', async () => {
    delete process.env.ADMIN_EMAIL
    process.env.ADMIN_PASSWORD = 'secret-pass'
    expect(adminConfigured()).toBe(false)
    expect(isAdminCredentials('', 'secret-pass')).toBe(false)
    expect(await adminToken()).toBeNull()
    expect(await isAdminToken('anything')).toBe(false)
  })

  it('accepts only the configured credentials (email case-insensitive) and its own token', async () => {
    process.env.ADMIN_EMAIL = 'Admin@Muat.my'
    process.env.ADMIN_PASSWORD = 'secret-pass'
    expect(isAdminCredentials('admin@muat.my', 'secret-pass')).toBe(true)
    expect(isAdminCredentials('admin@muat.my', 'wrong')).toBe(false)
    expect(isAdminCredentials('aina@muat.my', 'secret-pass')).toBe(false)
    const token = await adminToken()
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect(token).not.toContain('secret-pass')
    expect(await isAdminToken(token!)).toBe(true)
    expect(await isAdminToken('demo-aina')).toBe(false)
    process.env.ADMIN_PASSWORD = 'changed'
    expect(await isAdminToken(token!)).toBe(false)
  })
})
