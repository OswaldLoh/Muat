import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/domain/shared/errors'
import type { User, UserRole } from '@/domain/user/user'
import type { UnownedDataClaim, UserAccounts } from '../ports/user-accounts'
import { SignIn, SignUp } from './accounts'

class MemoryAccounts implements UserAccounts {
  users: (User & { password: string })[] = []
  async create(input: { email: string; password: string; name: string; role: UserRole }) {
    if (this.users.some(u => u.email === input.email)) throw new ValidationError('exists')
    const user = { id: `u${this.users.length + 1}`, ...input }
    this.users.push(user)
    return { id: user.id, email: user.email, name: user.name, role: user.role }
  }
  async verify(email: string, password: string) {
    const u = this.users.find(x => x.email === email && x.password === password)
    return u ? { id: u.id, email: u.email, name: u.name, role: u.role } : null
  }
  async exists(email: string) {
    return this.users.some(u => u.email === email)
  }
}

class RecordingClaim implements UnownedDataClaim {
  claimedFor: string[] = []
  async claimFor(ownerId: string) {
    this.claimedFor.push(ownerId)
  }
}

const demo = { email: 'aina@muat.my', password: 'muat2026', name: 'Aina Rahman' }

describe('accounts', () => {
  it('signs up a normal user, checking email, name and password', async () => {
    const accounts = new MemoryAccounts()
    const user = await new SignUp(accounts).execute({ email: ' Siti@Example.com ', password: 'long-enough', name: ' Siti ' })
    expect(user).toMatchObject({ email: 'siti@example.com', name: 'Siti', role: 'user' })
    await expect(new SignUp(accounts).execute({ email: 'not-an-email', password: 'long-enough', name: 'X' })).rejects.toThrow(ValidationError)
    await expect(new SignUp(accounts).execute({ email: 'a@b.co', password: 'short', name: 'X' })).rejects.toThrow(/at least 8/)
    await expect(new SignUp(accounts).execute({ email: 'a@b.co', password: 'long-enough', name: '  ' })).rejects.toThrow(/name/)
  })

  it('signs in with the right password only', async () => {
    const accounts = new MemoryAccounts()
    await new SignUp(accounts).execute({ email: 'siti@example.com', password: 'long-enough', name: 'Siti' })
    const signIn = new SignIn(accounts, new RecordingClaim(), demo)
    expect(await signIn.execute({ email: 'SITI@example.com', password: 'long-enough' })).toMatchObject({ name: 'Siti' })
    expect(await signIn.execute({ email: 'siti@example.com', password: 'wrong-pass' })).toBeNull()
    expect(await signIn.execute({ email: 'nobody@example.com', password: 'long-enough' })).toBeNull()
  })

  it("creates the demo account as an administrator on its first sign-in and gives it the old shared data", async () => {
    const accounts = new MemoryAccounts()
    const claim = new RecordingClaim()
    const signIn = new SignIn(accounts, claim, demo)
    const first = await signIn.execute({ email: 'aina@muat.my', password: 'muat2026' })
    expect(first).toMatchObject({ email: 'aina@muat.my', name: 'Aina Rahman', role: 'admin' })
    expect(claim.claimedFor).toEqual([first!.id])
    // A normal account from then on: signing in again does not claim anything new.
    expect(await signIn.execute({ email: 'aina@muat.my', password: 'muat2026' })).toMatchObject({ id: first!.id })
    expect(claim.claimedFor).toHaveLength(1)
    expect(await signIn.execute({ email: 'aina@muat.my', password: 'wrong' })).toBeNull()
  })
})
