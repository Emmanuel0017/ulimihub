export interface StoredObject {
  key: string;
  size: number;
  contentType?: string;
}

/**
 * Storage abstraction for photos, documents and exports.
 * Feature code depends on this class only, never on a concrete driver,
 * so moving from local disk to S3/MinIO is a config change.
 * (Abstract class so it can be used directly as a Nest injection token.)
 */
export abstract class StorageService {
  abstract put(key: string, data: Buffer, contentType?: string): Promise<StoredObject>;
  abstract get(key: string): Promise<Buffer>;
  abstract exists(key: string): Promise<boolean>;
  abstract delete(key: string): Promise<void>;
}
