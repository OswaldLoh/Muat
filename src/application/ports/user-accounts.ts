import type { User, UserRole } from '@/domain/user/user'

/** Where accounts live and passwords are checked: Supabase Auth, or a local file in development. */
export interface UserAccounts {
  /** Creates an account. Throws ValidationError if the email is already registered. */
  create(input: { email: string; password: string; name: string; role: UserRole }): Promise<User>
  /** The account for these credentials, or null if the email or password is wrong. */
  verify(email: string, password: string): Promise<User | null>
  /** Whether an account exists for this email. */
  exists(email: string): Promise<boolean>
}

/**
 * Gives everything made before accounts existed (rooms, houses, furniture, Hi3D jobs with no
 * owner) to one user. Run once, when the original demo account first signs in.
 */
export interface UnownedDataClaim {
  claimFor(ownerId: string): Promise<void>
}
