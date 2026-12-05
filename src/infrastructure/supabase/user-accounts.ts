import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { UnownedDataClaim, UserAccounts } from '@/application/ports/user-accounts'
import { ValidationError } from '@/domain/shared/errors'
import type { User, UserRole } from '@/domain/user/user'

type ProfileRow = { id: string; email: string; name: string; role: UserRole }

/**
 * Accounts in Supabase Auth; name and role in public.profiles (migration 0016). Accounts are created
 * confirmed (no confirmation email), so people can sign in straight after signing up.
 */
export class SupabaseUserAccounts implements UserAccounts {
  constructor(
    private readonly db: SupabaseClient,
    private readonly url: string,
    private readonly key: string,
  ) {}

  async create(input: { email: string; password: string; name: string; role: UserRole }): Promise<User> {
    const { data, error } = await this.db.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { name: input.name },
    })
    if (error || !data.user) {
      if (error && (error.status === 422 || /already|registered|exists/i.test(error.message))) {
        throw new ValidationError('An account with this email already exists. Sign in instead.')
      }
      throw new Error(`Creating the account failed: ${error?.message ?? 'no user returned'}`)
    }
    const profile: ProfileRow = { id: data.user.id, email: input.email, name: input.name, role: input.role }
    const { error: profileError } = await this.db.from('profiles').upsert(profile)
    if (profileError) throw new Error(`Saving the profile failed: ${profileError.message}`)
    return profile
  }

  async verify(email: string, password: string): Promise<User | null> {
    // A throwaway client: signing in stores a session on the client, which must not leak between requests.
    const client = createClient(this.url, this.key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.status === 400 || error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') return null
      throw new Error(`Signing in failed: ${error.message}`)
    }
    const authUser = data.user
    if (!authUser) return null
    const { data: found, error: readError } = await this.db
      .from('profiles')
      .select('id, email, name, role')
      .eq('id', authUser.id)
      .maybeSingle<ProfileRow>()
    if (readError) throw new Error(`Loading the profile failed: ${readError.message}`)
    if (found) return found
    // An account made outside the app (e.g. in the Supabase dashboard): give it a profile now.
    const metaName = typeof authUser.user_metadata?.name === 'string' ? authUser.user_metadata.name : ''
    const profile: ProfileRow = { id: authUser.id, email, name: metaName || email.split('@')[0], role: 'user' }
    const { error: insertError } = await this.db.from('profiles').upsert(profile)
    if (insertError) throw new Error(`Saving the profile failed: ${insertError.message}`)
    return profile
  }

  async exists(email: string): Promise<boolean> {
    const { count, error } = await this.db.from('profiles').select('id', { count: 'exact', head: true }).eq('email', email)
    if (error) throw new Error(`Checking the account failed: ${error.message}`)
    return (count ?? 0) > 0
  }
}

export class SupabaseUnownedDataClaim implements UnownedDataClaim {
  constructor(private readonly db: SupabaseClient) {}

  async claimFor(ownerId: string): Promise<void> {
    const { error } = await this.db.rpc('claim_unowned_data', { p_owner: ownerId })
    if (error) throw new Error(`Moving the demo data to the account failed: ${error.message}`)
  }
}
