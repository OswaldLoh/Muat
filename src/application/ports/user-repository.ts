import type { User } from '@/domain/user/user'

export interface UserRepository {
  /** Email must already be normalised. Null when no account has it. */
  findByEmail(email: string): Promise<User | null>
  findById(id: string): Promise<User | null>
  /** Throws ConflictError when the email is taken (also under a race). */
  create(user: User): Promise<void>
}

/** The email is already registered. Mapped to HTTP 409. */
export class EmailTakenError extends Error {
  constructor() {
    super('An account with this email already exists')
    this.name = 'EmailTakenError'
  }
}
