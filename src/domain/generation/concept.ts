/**
 * One text-to-image request: the shopper's description, what was drawn from it, and the images
 * offered to choose from. The chosen image then goes to Hi3D like an uploaded photo.
 */
export type Concept = {
  id: string
  prompt: string
  name: string
  imagePrompt: string
  imageUrls: readonly string[]
  createdAt: Date
}
