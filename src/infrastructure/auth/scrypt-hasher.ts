import 'server-only'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { PasswordHasher } from '@/application/ports/password-hasher'

const N = 16384
const KEY_LENGTH = 64

const derive = (password: string, salt: Buffer, n: number) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, { N: n, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => (error ? reject(error) : resolve(key)))
  })

/** scrypt with a random salt per password. Format: `scrypt$N$salt$hash` (base64url). */
export class ScryptPasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16)
    return `scrypt$${N}$${salt.toString('base64url')}$${(await derive(password, salt, N)).toString('base64url')}`
  }

  async verify(password: string, stored: string): Promise<boolean> {
    const [scheme, n, salt, hash] = stored.split('$')
    if (scheme !== 'scrypt' || !salt || !hash || !Number.isInteger(Number(n))) return false
    const expected = Buffer.from(hash, 'base64url')
    const actual = await derive(password, Buffer.from(salt, 'base64url'), Number(n))
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  }
}
