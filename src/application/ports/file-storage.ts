export type StorageBucket = 'uploads' | 'models'

export interface FileStorage {
  /** Stores the bytes and returns a public URL. */
  upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array; contentType: string }): Promise<{ url: string }>
}
