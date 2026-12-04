import type { Clock, IdGenerator } from '@/application/ports/system'

export const uuidGenerator: IdGenerator = { next: () => crypto.randomUUID() }
export const systemClock: Clock = { now: () => new Date() }
