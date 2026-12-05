export type StorageBucket = 'uploads' | 'models'

export type StoredFile = { bytes: Uint8Array; contentType: string }

/** Where the browser sends a file itself: PUT the raw bytes to `url` with `headers`. */
export type UploadTarget = { url: string; headers: Record<string, string> }

export interface FileStorage {
  /** Stores the bytes and returns a URL the browser can load. */
  upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array; contentType: string }): Promise<{ url: string }>
  /**
   * Reads back a file this storage returned a URL for. Throws ValidationError for any other URL,
   * so callers can never be used to fetch arbitrary addresses.
   */
  read(url: string): Promise<StoredFile>
  /**
   * Lets the browser upload one file straight to storage, so large files never pass through the
   * app server (Vercel refuses request bodies over 4.5 MB). Returns where to send it and the URL
   * it will be served at. The target accepts only this path, this content type and at most maxBytes.
   */
  createUploadTarget(input: {
    bucket: StorageBucket
    path: string
    contentType: string
    maxBytes: number
  }): Promise<{ upload: UploadTarget; url: string }>
  /** Reads a file by bucket and path. Throws NotFoundError when it does not exist. */
  readObject(input: { bucket: StorageBucket; path: string }): Promise<StoredFile>
  /** True when `url` points at a file in this storage (what upload/createUploadTarget returned). */
  owns(url: string): boolean
  /** Deletes a file. Does nothing when it does not exist. */
  remove(input: { bucket: StorageBucket; path: string }): Promise<void>
}
