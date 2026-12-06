import { describe, expect, it } from 'vitest'
import { SESSION_MAX_AGE_S, signSession, verifySession } from './session'

const user = { id: 'u1', role: 'user' as const, name: 'Siti', email: 'siti@example.com' }

describe('signed session cookie', () => {
  it('round-trips who is signed in', async () => {
    const value = await signSession(user)
    expect(await verifySession(value)).toMatchObject({ sub: 'u1', role: 'user', name: 'Siti', email: 'siti@example.com' })
  })

  it('rejects an edited cookie, e.g. one that claims the admin role', async () => {
    const [payload, signature] = (await signSession(user)).split('.')
    const forged = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    forged.role = 'admin'
    const edited = btoa(JSON.stringify(forged)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(await verifySession(`${edited}.${signature}`)).toBeNull()
    // Swap the first character for a different one (a fixed 'x' is a no-op when the signature starts with 'x').
    const other = signature[0] === 'A' ? 'B' : 'A'
    expect(await verifySession(`${payload}.${other}${signature.slice(1)}`)).toBeNull()
  })

  it('rejects missing, malformed and expired sessions', async () => {
    expect(await verifySession(undefined)).toBeNull()
    expect(await verifySession('demo-aina')).toBeNull()
    const now = Date.now()
    const value = await signSession(user, now)
    expect(await verifySession(value, now + (SESSION_MAX_AGE_S - 60) * 1000)).not.toBeNull()
    expect(await verifySession(value, now + (SESSION_MAX_AGE_S + 60) * 1000)).toBeNull()
  })
})
