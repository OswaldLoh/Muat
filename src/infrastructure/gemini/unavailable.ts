import type { ChatEvent, ChatModel } from '@/application/ports/chat-model'
import type { ConceptBrief, ConceptBriefWriter } from '@/application/ports/concept-brief-writer'
import type { GeneratedImage, ImageGenerator } from '@/application/ports/image-generator'
import { ServiceUnavailableError } from '@/application/errors'

const MESSAGE = 'Text-to-3D is not configured on this server (set GEMINI_API_KEY). Upload a photo instead.'

/** Used when no Gemini key is configured: the UI hides the option, and the API answers 503. */
export class UnavailableConceptBriefWriter implements ConceptBriefWriter {
  async write(): Promise<ConceptBrief> {
    throw new ServiceUnavailableError(MESSAGE)
  }
}

export class UnavailableImageGenerator implements ImageGenerator {
  async generate(): Promise<GeneratedImage> {
    throw new ServiceUnavailableError('Text-to-3D is not configured on this server (set POLLINATIONS_API_KEY). Upload a photo instead.')
  }
}

/** MuatImagine chat without a Gemini key: the chat route answers 503 with this message. */
export class UnavailableChatModel implements ChatModel {
  async *stream(): AsyncIterable<ChatEvent> {
    throw new ServiceUnavailableError('MuatImagine is not configured on this server (set GEMINI_API_KEY).')
  }
}
