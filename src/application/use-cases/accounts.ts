import { validSignUp, type User } from '@/domain/user/user'
import type { UnownedDataClaim, UserAccounts } from '../ports/user-accounts'

/** The original single demo account. Its first sign-in creates it as an administrator. */
export type DemoAccount = { email: string; password: string; name: string }

export class SignUp {
  constructor(private readonly accounts: UserAccounts) {}

  async execute(input: { email: string; password: string; name: string }): Promise<User> {
    return this.accounts.create({ ...validSignUp(input), role: 'user' })
  }
}

export class SignIn {
  constructor(
    private readonly accounts: UserAccounts,
    private readonly claim: UnownedDataClaim,
    private readonly demo: DemoAccount,
  ) {}

  /** The signed-in user, or null for a wrong email or password. */
  async execute(input: { email: string; password: string }): Promise<User | null> {
    const email = input.email.trim().toLowerCase()
    const user = await this.accounts.verify(email, input.password)
    if (user) return user
    // The demo login predates accounts: on its first use, create it as an administrator and give it
    // everything that was made in the shared demo workspace, so nothing is lost.
    if (email === this.demo.email && input.password === this.demo.password && !(await this.accounts.exists(email))) {
      const created = await this.accounts.create({ email, password: this.demo.password, name: this.demo.name, role: 'admin' })
      await this.claim.claimFor(created.id)
      return created
    }
    return null
  }
}
