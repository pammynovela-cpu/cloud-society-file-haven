/** Real capacity reported by the storage provider. Never fabricate these numbers. */
export interface StorageCapacity {
  totalBytes: number;
  usedBytes: number;
}

/**
 * Contract every storage backend implements. The rest of the app only talks to this
 * interface, so the provider can be swapped or provisioned later without touching screens.
 */
export interface StorageProvider {
  id: string;
  /** Name shown to the user in Configurações. */
  label: string;
  /** Largest single file the provider accepts, in bytes. */
  maxFileBytes: number;
  upload(path: string, file: File): Promise<void>;
  remove(paths: string[]): Promise<void>;
  /** Reads the file through the signed-in user's own access; never mints a shareable link. */
  download(path: string): Promise<Blob>;
  createObjectUrl(
    path: string,
    options: { expiresInSeconds: number; downloadName?: string },
  ): Promise<string>;
  /** Null when the provider does not report its real capacity. */
  getCapacity(): Promise<StorageCapacity | null>;
}
