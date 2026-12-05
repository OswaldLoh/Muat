/**
 * Wraps the item's visual description in fixed instructions for a product shot that Hi3D turns
 * into a clean model: one whole item, centred, three-quarter view, plain white background, soft
 * light. The shopper's own text never reaches the image model unwrapped.
 */
export function conceptImagePrompt(visualDescription: string): string {
  return [
    `A professional studio product photograph of one piece of furniture: ${visualDescription.trim().replace(/\.$/, '')}.`,
    'Composition: the entire item is fully visible and centred, with clear empty space on every side. Three-quarter front view from slightly above, so the front, one side and the top are visible.',
    'Background: seamless plain white studio background. Nothing else is in the frame.',
    'Lighting: soft, even, diffuse studio light. No hard shadows, no cast shadow on the floor, no reflections.',
    'Style: photorealistic, sharp focus, true-to-life materials, colours and proportions.',
    'Show only this one item. No people, pets, plants, decor, props, room or scenery. No text, labels, logos, brand marks or watermarks.',
  ].join('\n')
}
