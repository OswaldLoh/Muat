export type StorageBucket = 'uploads' | 'models'

export type StoredFile = { bytes: Uint8Array; contentType: string }

export interface FileStorage {
  /** Stores the bytes and returns a URL the browser can load. */
  upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array; contentType: string }): Promise<{ url: string }>
  /**
   * Reads back a file this storage returned a URL for. Throws ValidationError for any other URL,
   * so callers can never be used to fetch arbitrary addresses.
   */
  read(url: string): Promise<StoredFile>
}
