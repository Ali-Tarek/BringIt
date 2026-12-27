export type StoredObjectKind = "id" | "receipt";

export interface StorageProvider {
  put(key: string, body: Buffer, kind: StoredObjectKind): Promise<void>;
  get(key: string, kind: StoredObjectKind): Promise<Buffer>;
  delete(key: string, kind: StoredObjectKind): Promise<void>;
  createSignedUrl(
    key: string,
    kind: StoredObjectKind,
    expiresInSeconds: number,
  ): Promise<string>;
}
