import { beforeEach, describe, expect, it } from 'vitest'
import type { ConceptBrief, ConceptBriefWriter } from '../ports/concept-brief-writer'
import type { ConceptRepository } from '../ports/concept-repository'
import type { FileStorage } from '../ports/file-storage'
import type { GeneratedImage, ImageGenerator } from '../ports/image-generator'
import type { Concept } from '@/domain/generation/concept'
import { ValidationError } from '@/domain/shared/errors'
import { QuotaExceededError } from '../errors'
import { conceptImagePrompt } from './concept-image-prompt'
import { GenerateConcepts } from './generate-concepts'

const clock = { now: () => new Date('2026-12-05T08:00:00Z') }

const sofa: ConceptBrief = {
  isHomeItem: true,
  name: 'Grey 3-seater fabric sofa',
  dims: { w: 200, d: null, h: null },
  visualDescription: 'A grey woven-fabric three-seater sofa with slim wooden legs.',
}

class FakeWriter implements ConceptBriefWriter {
  brief = sofa
  calls: string[] = []
  async write(input: { text: string }) {
    this.calls.push(input.text)
    return this.brief
  }
}

class FakeImages implements ImageGenerator {
  prompts: string[] = []
  failures: Error[] = []
  async generate(input: { prompt: string }): Promise<GeneratedImage> {
    this.prompts.push(input.prompt)
    const failure = this.failures.shift()
    if (failure) throw failure
    return { bytes: new Uint8Array([0xff, 0xd8]), contentType: 'image/jpeg' }
  }
}

class InMemoryConcepts implements ConceptRepository {
  items: Concept[] = []
  async save(c: Concept) {
    this.items.push(c)
  }
  async countCreatedSince(since: Date) {
    return this.items.filter(c => c.createdAt >= since).length
  }
}

const stored: string[] = []
const storage: FileStorage = {
  upload: async ({ bucket, path }) => {
    stored.push(`${bucket}/${path}`)
    return { url: `https://storage/${bucket}/${path}` }
  },
  read: async () => {
    throw new Error('not used')
  },
  createUploadTarget: async () => {
    throw new Error('not used')
  },
  owns: url => url.startsWith('https://storage/'),
  readObject: async () => {
    throw new Error('not used')
  },
  remove: async () => {},
}

describe('GenerateConcepts', () => {
  let writer: FakeWriter
  let images: FakeImages
  let concepts: InMemoryConcepts
  let useCase: GenerateConcepts

  beforeEach(() => {
    stored.length = 0
    writer = new FakeWriter()
    images = new FakeImages()
    concepts = new InMemoryConcepts()
    useCase = new GenerateConcepts(writer, images, storage, concepts, { next: () => 'c1' }, clock, 30)
  })

  it('draws two images from the template, stores them and returns the name and stated size', async () => {
    const result = await useCase.execute({ prompt: '  2m   grey sofa ' })

    expect(writer.calls).toEqual(['2m grey sofa'])
    expect(images.prompts).toEqual([conceptImagePrompt(sofa.visualDescription), conceptImagePrompt(sofa.visualDescription)])
    expect(stored).toEqual(['uploads/concept-c1-1.jpg', 'uploads/concept-c1-2.jpg'])
    expect(result).toEqual({
      id: 'c1',
      name: 'Grey 3-seater fabric sofa',
      dims: { w: 200, d: null, h: null },
      imageUrls: ['https://storage/uploads/concept-c1-1.jpg', 'https://storage/uploads/concept-c1-2.jpg'],
    })
    expect(concepts.items).toHaveLength(1)
    expect(concepts.items[0]).toMatchObject({ prompt: '2m grey sofa', imagePrompt: conceptImagePrompt(sofa.visualDescription) })
  })

  it('wraps the description in fixed product-shot instructions', () => {
    const prompt = conceptImagePrompt('A walnut coffee table.')
    expect(prompt).toContain('one piece of furniture: A walnut coffee table.')
    expect(prompt).toContain('plain white studio background')
    expect(prompt).toContain('Three-quarter front view')
    expect(prompt).toContain('No text, labels, logos')
  })

  it('still offers one image when the other fails', async () => {
    images.failures = [new Error('flaky')]
    const result = await useCase.execute({ prompt: 'grey sofa' })
    expect(result.imageUrls).toEqual(['https://storage/uploads/concept-c1-1.jpg'])
  })

  it('reports the provider error and records nothing when both images fail', async () => {
    images.failures = [new ValidationError('blocked'), new ValidationError('blocked')]
    await expect(useCase.execute({ prompt: 'grey sofa' })).rejects.toThrow('blocked')
    expect(concepts.items).toHaveLength(0)
  })

  it('refuses text that is not a home item, before drawing anything', async () => {
    writer.brief = { ...sofa, isHomeItem: false }
    await expect(useCase.execute({ prompt: 'a red sports car' })).rejects.toThrow(ValidationError)
    expect(images.prompts).toHaveLength(0)
  })

  it('refuses descriptions that are too short or too long', async () => {
    await expect(useCase.execute({ prompt: ' a ' })).rejects.toThrow(ValidationError)
    await expect(useCase.execute({ prompt: 'x'.repeat(501) })).rejects.toThrow(ValidationError)
    expect(writer.calls).toHaveLength(0)
  })

  it('stops at the daily cap without calling the LLM or the image model', async () => {
    useCase = new GenerateConcepts(writer, images, storage, concepts, { next: () => 'c2' }, clock, 1)
    concepts.items.push({ id: 'old', prompt: 'p', name: 'n', imagePrompt: 'i', imageUrls: [], createdAt: new Date('2026-12-05T07:00:00Z') })
    await expect(useCase.execute({ prompt: 'grey sofa' })).rejects.toThrow(QuotaExceededError)
    expect(writer.calls).toHaveLength(0)
  })
})
