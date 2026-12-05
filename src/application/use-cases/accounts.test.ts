import { describe, expect, it } from 'vitest'
import { UnauthorizedError } from '../errors'
import { ValidationError } from '@/domain/shared/errors'
import type { User } from '@/domain/user/user'
import { EmailTakenError, type UserRepository } from '../ports/user-repository'
import type { PasswordHasher } from '../ports/password-hasher'
import { SignIn, SignUp } from './accounts'

class Users implements UserRepository {
  all: User[] = []
  async findByEmail(email: string) {
    return this.all.find(u => u.email === email) ?? null
  }
  async findById(id: string) {
    return this.all.find(u => u.id === id) ?? null
  }
  async create(user: User) {
    this.all.push(user)
  }
}

const hasher: PasswordHasher = { hash: async p => `h:${p}`, verify: async (p, h) => h === `h:${p}` }
let n = 0
const ids = { next: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` }
const clock = { now: () => new Date('2026-12-05T10:00:00Z') }

describe('SignUp / SignIn', () => {
  const setup = () => {
    const users = new Users()
    return { users, signUp: new SignUp(users, hasher, ids, clock), signIn: new SignIn(users, hasher) }
  }

  it('creates an account with a normalised email and a hashed password', async () => {
    const { users, signUp } = setup()
    const user = await signUp.execute({ email: '  Aina@Muat.my ', name: ' Aina  Rahman ', password: 'correct horse' })
    expect(user).toMatchObject({ email: 'aina@muat.my', name: 'Aina Rahman', passwordHash: 'h:correct horse' })
    expect(users.all).toHaveLength(1)
  })

  it('rejects a taken email whatever its capitals, a bad email, a short password and an empty name', async () => {
    const { signUp } = setup()
    await signUp.execute({ email: 'a@b.co', name: 'A', password: 'password1' })
    await expect(signUp.execute({ email: 'A@B.CO', name: 'B', password: 'password2' })).rejects.toBeInstanceOf(EmailTakenError)
    await expect(signUp.execute({ email: 'not-an-email', name: 'B', password: 'password2' })).rejects.toBeInstanceOf(ValidationError)
    await expect(signUp.execute({ email: 'c@d.co', name: 'B', password: 'short' })).rejects.toBeInstanceOf(ValidationError)
    await expect(signUp.execute({ email: 'c@d.co', name: '  ', password: 'password2' })).rejects.toBeInstanceOf(ValidationError)
  })

  it('signs in with the right password and gives one message for every failure', async () => {
    const { signUp, signIn } = setup()
    const made = await signUp.execute({ email: 'a@b.co', name: 'A', password: 'password1' })
    expect((await signIn.execute({ email: ' A@b.co', password: 'password1' })).id).toBe(made.id)
    for (const input of [
      { email: 'a@b.co', password: 'wrong-pass' },
      { email: 'nobody@b.co', password: 'password1' },
      { email: 'garbage', password: 'password1' },
    ]) {
      await expect(signIn.execute(input)).rejects.toThrow(new UnauthorizedError('Email or password is incorrect'))
    }
  })
})
