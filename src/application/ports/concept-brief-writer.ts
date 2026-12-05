/**
 * Reads a shopper's free-text description of a furniture item (any language) and turns it into
 * what the app needs: a name, any size the text states, and a clean English visual description.
 */
export interface ConceptBriefWriter {
  write(input: { text: string }): Promise<ConceptBrief>
}

export type ConceptBrief = {
  /** False when the text does not describe furniture or a home item: nothing is generated then. */
  isHomeItem: boolean
  /** Short product name, e.g. "Grey 3-seater fabric sofa". */
  name: string
  /** Sizes in cm, only when the text states them; null otherwise (the shopper fills them in). */
  dims: { w: number | null; d: number | null; h: number | null }
  /** English description of the item's look only (shape, materials, colours, style, details). */
  visualDescription: string
}
