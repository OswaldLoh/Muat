import { describe, expect, it } from 'vitest'
import { InvalidStateError, ValidationError } from '../shared/errors'
import { markJobFailed, markJobReady, newGenerationJob } from './generation-job'

const now = new Date('2026-12-05T08:00:00Z')
const job = () => newGenerationJob({ id: 'j1', projectId: 'p1', externalJobId: 'x1', imageUrls: ['https://a/img.jpg'], now })

describe('generation job', () => {
  it('needs at least one image', () => {
    expect(() => newGenerationJob({ id: 'j', projectId: 'p', externalJobId: 'x', imageUrls: [], now })).toThrow(ValidationError)
  })

  it('moves from pending to ready exactly once', () => {
    const ready = markJobReady(job(), 'https://cdn/m.glb', { w: 1, d: 1, h: 1 }, now)
    expect(ready.status).toBe('ready')
    expect(() => markJobFailed(ready, 'late', now)).toThrow(InvalidStateError)
  })
})
