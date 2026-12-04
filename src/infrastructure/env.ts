import 'server-only'

/** Reads a required environment variable and fails fast when it is missing. */
export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required environment variable ${name} (see .env.example)`)
  return value
}
