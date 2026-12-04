import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { LocalStorageDriver } from './local-storage.driver';

describe('LocalStorageDriver', () => {
  let dir: string;
  let storage: LocalStorageDriver;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'ulimihub-storage-'));
    storage = new LocalStorageDriver(dir);
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('stores, reads, checks and deletes objects (including nested keys)', async () => {
    const key = 'org-1/crop-health/photo.jpg';
    const out = await storage.put(key, Buffer.from('abc'), 'image/jpeg');
    expect(out).toEqual({ key, size: 3, contentType: 'image/jpeg' });
    expect(await storage.exists(key)).toBe(true);
    expect((await storage.get(key)).toString()).toBe('abc');
    await storage.delete(key);
    expect(await storage.exists(key)).toBe(false);
  });

  it('refuses keys that escape the storage root', async () => {
    await expect(storage.put('../evil.txt', Buffer.from('x'))).rejects.toThrow('Invalid storage key');
    await expect(storage.get('a/../../evil.txt')).rejects.toThrow('Invalid storage key');
    expect(await storage.exists('../evil.txt')).toBe(false);
  });
});
