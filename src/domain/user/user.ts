import { ValidationError } from '../shared/errors'

/** Someone with a Muat account. Administrators also manage the catalogue and Suggested presets. */
export type UserRole = 'user' | 'admin'

export type User = Readonly<{
  id: string
  email: string
  name: string
  role: UserRole
}>

/** Who is making a request: enough to check what they may see and change. */
export type Actor = Readonly<{ id: string; role: UserRole }>

export const PASSWORD_MIN = 8

export function validSignUp(input: { email: string; password: string; name: string }) {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ValidationError('Enter a valid email address')
  if (name.length === 0 || name.length > 80) throw new ValidationError('Enter your name (up to 80 characters)')
  if (input.password.length < PASSWORD_MIN) throw new ValidationError(`Use a password of at least ${PASSWORD_MIN} characters`)
  if (input.password.length > 200) throw new ValidationError('That password is too long')
  return { email, name, password: input.password }
}

/** Initials for the avatar: first letters of the first two words of the name. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}
