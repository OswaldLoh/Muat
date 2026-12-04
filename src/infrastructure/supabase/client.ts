import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { requireEnv } from '../env'

/** Server-side client with the service-role key. Never import this from client components. */
export function createSupabaseServerClient(): SupabaseClient {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  })
}
