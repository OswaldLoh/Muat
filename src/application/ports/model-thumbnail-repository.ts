/** Stored snapshot images of 3D models, keyed by thumbnailKey(modelUrl, dims). */
export interface ModelThumbnailRepository {
  /** URLs of the snapshots that exist, by key. Keys without one are left out. */
  find(keys: readonly string[]): Promise<Record<string, string>>
  /**
   * Records a snapshot unless the key already has one (the first one wins, so nobody can replace
   * a picture another user sees). Returns the URL now stored for the key.
   */
  saveIfAbsent(key: string, imageUrl: string, now: Date): Promise<string>
}
