import { ValidationError } from '../shared/errors'

export const MIN_PASSWORD_LENGTH = 8

export type User = Readonly<{
  id: string
  email: string
  name: string
  /** Salted hash from the PasswordHasher port; never the password itself. */
  passwordHash: string
  createdAt: Date
}>

/** Lower-cased, trimmed email. Throws ValidationError when it cannot be an address. */
export function normalizeEmail(email: string): string {
  const value = email.trim().toLowerCase()
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new ValidationError('Enter a valid email address')
  return value
}

export function validName(name: string): string {
  const value = name.trim().replace(/\s+/g, ' ')
  if (value.length < 1 || value.length > 80) throw new ValidationError('Name must be 1–80 characters')
  return value
}

export function validPassword(password: string): string {
  if (password.length < MIN_PASSWORD_LENGTH) throw new ValidationError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  if (password.length > 200) throw new ValidationError('Password is too long')
  return password
}

/** Two letters for the avatar: first letters of the first and last word. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}
