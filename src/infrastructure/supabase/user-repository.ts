import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { EmailTakenError, type UserRepository } from '@/application/ports/user-repository'
import type { User } from '@/domain/user/user'

type UserRow = { id: string; email: string; name: string; password_hash: string; created_at: string }

const toUser = (r: UserRow): User => ({ id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: new Date(r.created_at) })

/** Accounts in `public.app_users` (migration 0008), read and written with the service-role key. */
export class SupabaseUserRepository implements UserRepository {
  constructor(private readonly db: SupabaseClient) {}

  async findByEmail(email: string): Promise<User | null> {
    // Emails are stored lower-case (normalizeEmail), and the unique index is on lower(email).
    const { data, error } = await this.db.from('app_users').select('*').eq('email', email).maybeSingle<UserRow>()
    if (error) throw new Error(`Looking up the account failed: ${error.message}`)
    return data ? toUser(data) : null
  }

  async findById(id: string): Promise<User | null> {
    const { data, error } = await this.db.from('app_users').select('*').eq('id', id).maybeSingle<UserRow>()
    if (error) throw new Error(`Looking up the account failed: ${error.message}`)
    return data ? toUser(data) : null
  }

  async create(user: User): Promise<void> {
    const { error } = await this.db.from('app_users').insert({
      id: user.id,
      email: user.email,
      name: user.name,
      password_hash: user.passwordHash,
      created_at: user.createdAt.toISOString(),
    })
    if (error?.code === '23505') throw new EmailTakenError()
    if (error) throw new Error(`Creating the account failed: ${error.message}`)
  }
}
