import 'server-only'
import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { UnownedDataClaim, UserAccounts } from '@/application/ports/user-accounts'
import { ValidationError } from '@/domain/shared/errors'
import type { User, UserRole } from '@/domain/user/user'
import { LOCAL_DATA_DIR } from './local-store'

const scrypt = (password: string, salt: Buffer, keylen: number) =>
  new Promise<Buffer>((resolve, reject) => scryptCallback(password, salt, keylen, (error, key) => (error ? reject(error) : resolve(key))))

type StoredUser = User & { passwordHash: string }

const usersFile = () => path.join(LOCAL_DATA_DIR, 'users.json')

async function readUsers(): Promise<StoredUser[]> {
  try {
    return JSON.parse(await readFile(usersFile(), 'utf8')) as StoredUser[]
  } catch {
    return []
  }
}

async function writeUsers(users: StoredUser[]) {
  await mkdir(LOCAL_DATA_DIR, { recursive: true })
  await writeFile(usersFile(), JSON.stringify(users, null, 2))
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('hex')}$${(await scrypt(password, salt, 64)).toString('hex')}`
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  const actual = await scrypt(password, Buffer.from(salt, 'hex'), expected.length)
  return timingSafeEqual(actual, expected)
}

function publicUser(user: StoredUser): User {
  return { id: user.id, email: user.email, name: user.name, role: user.role }
}

/** Development accounts in .data/users.json, with scrypt-hashed passwords. Supabase is used in production. */
export class LocalUserAccounts implements UserAccounts {
  async create(input: { email: string; password: string; name: string; role: UserRole }): Promise<User> {
    const users = await readUsers()
    if (users.some(u => u.email === input.email)) throw new ValidationError('An account with this email already exists. Sign in instead.')
    const user: StoredUser = {
      id: randomUUID(),
      email: input.email,
      name: input.name,
      role: input.role,
      passwordHash: await hashPassword(input.password),
    }
    await writeUsers([...users, user])
    return publicUser(user)
  }

  async verify(email: string, password: string): Promise<User | null> {
    const user = (await readUsers()).find(u => u.email === email)
    return user && (await passwordMatches(password, user.passwordHash)) ? publicUser(user) : null
  }

  async exists(email: string): Promise<boolean> {
    return (await readUsers()).some(u => u.email === email)
  }
}

/** Gives every local project, library item and job without an owner to one user. */
export class LocalUnownedDataClaim implements UnownedDataClaim {
  async claimFor(ownerId: string): Promise<void> {
    for (const dir of ['projects', 'library', 'jobs']) {
      const folder = path.join(LOCAL_DATA_DIR, dir)
      let files: string[] = []
      try {
        files = (await readdir(folder)).filter(f => f.endsWith('.json'))
      } catch {
        continue
      }
      for (const file of files) {
        const full = path.join(folder, file)
        const record = JSON.parse(await readFile(full, 'utf8')) as { ownerId?: string | null; isPreset?: boolean }
        if (record.ownerId || record.isPreset) continue
        await writeFile(full, JSON.stringify({ ...record, ownerId }, null, 2))
      }
    }
  }
}
