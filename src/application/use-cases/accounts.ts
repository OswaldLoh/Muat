import { normalizeEmail, validName, validPassword, type User } from '@/domain/user/user'
import { UnauthorizedError } from '../errors'
import { EmailTakenError, type UserRepository } from '../ports/user-repository'
import type { PasswordHasher } from '../ports/password-hasher'
import type { Clock, IdGenerator } from '../ports/system'

export class SignUp {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { email: string; name: string; password: string }): Promise<User> {
    const email = normalizeEmail(input.email)
    const name = validName(input.name)
    const password = validPassword(input.password)
    if (await this.users.findByEmail(email)) throw new EmailTakenError()
    const user: User = { id: this.ids.next(), email, name, passwordHash: await this.hasher.hash(password), createdAt: this.clock.now() }
    await this.users.create(user)
    return user
  }
}

/** A dummy hash so an unknown email costs the same time as a wrong password. */
const NO_SUCH_USER = 'scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

export class SignIn {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute(input: { email: string; password: string }): Promise<User> {
    let email: string
    try {
      email = normalizeEmail(input.email)
    } catch {
      throw new UnauthorizedError('Email or password is incorrect')
    }
    const user = await this.users.findByEmail(email)
    const ok = await this.hasher.verify(input.password, user?.passwordHash ?? NO_SUCH_USER)
    if (!user || !ok) throw new UnauthorizedError('Email or password is incorrect')
    return user
  }
}

export class GetUser {
  constructor(private readonly users: UserRepository) {}

  async execute(input: { id: string }): Promise<User | null> {
    return this.users.findById(input.id)
  }
}
