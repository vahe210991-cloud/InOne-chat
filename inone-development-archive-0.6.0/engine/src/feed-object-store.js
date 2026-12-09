// Feed-only filesystem object store with atomic create-if-absent publication.
// The shared chat object store deliberately keeps its existing overwrite semantics.
import { createWriteStream } from 'node:fs';
import { link, mkdir, open, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const OBJECT_KEY = /^[a-f0-9]{32}$/;

export function createFeedFsObjectStore(directory) {
  const root = path.resolve(directory);
  const fileOf = (key) => {
    if (typeof key !== 'string' || !OBJECT_KEY.test(key)) {
      throw new TypeError('Feed object key must be a 32-character lowercase hex ID');
    }
    return path.join(root, key);
  };

  const syncDirectory = async () => {
    let handle;
    try {
      handle = await open(root, 'r');
      await handle.sync();
    } catch (error) {
      if (!['EINVAL', 'ENOTSUP', 'EISDIR', 'EPERM'].includes(error.code)) throw error;
    } finally {
      await handle?.close().catch(() => {});
    }
  };

  const putStream = async (key, source, { transform = null, signal } = {}) => {
    const target = fileOf(key);
    await mkdir(root, { recursive: true, mode: 0o700 });
    const temporary = path.join(root, '.' + key + '.' + randomBytes(16).toString('hex') + '.tmp');
    const handle = await open(temporary, 'wx', 0o600);
    let published = false;
    try {
      const sink = createWriteStream(temporary, { fd: handle.fd, autoClose: false });
      if (transform) await pipeline(source, transform, sink, { signal });
      else await pipeline(source, sink, { signal });
      await handle.sync();
      await handle.close();
      if (signal?.aborted) {
        throw signal.reason instanceof Error ? signal.reason : new Error('Feed object write was aborted');
      }

      // link() creates the final name atomically and fails with EEXIST without
      // replacing an existing object. Temp and target live on the same filesystem.
      await link(temporary, target);
      published = true;
      await rm(temporary, { force: true });
      await syncDirectory();

      const stored = await open(target, 'r');
      try {
        return { size: (await stored.stat()).size };
      } finally {
        await stored.close();
      }
    } catch (error) {
      await handle.close().catch(() => {});
      await rm(temporary, { force: true }).catch(() => {});
      if (published) {
        await syncDirectory().catch(() => {});
        const publicationError = new Error('Feed object was published but post-publication confirmation failed', { cause: error });
        publicationError.code = 'FEED_OBJECT_PUBLISHED';
        throw publicationError;
      }
      if (error.code === 'EEXIST') {
        const collision = new Error('Feed object already exists; refusing to overwrite it');
        collision.code = 'FEED_OBJECT_EXISTS';
        collision.cause = error;
        throw collision;
      }
      throw error;
    }
  };

  return {
    root,
    async put(key, bytes) {
      return putStream(key, Readable.from([Buffer.from(bytes)]));
    },
    putStream,
    async get(key) {
      try {
        return await readFile(fileOf(key));
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async getStream(key, { signal } = {}) {
      let handle;
      try {
        handle = await open(fileOf(key), 'r');
        return handle.createReadStream({ signal });
      } catch (error) {
        await handle?.close().catch(() => {});
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async remove(key) {
      await rm(fileOf(key), { force: true });
      await syncDirectory();
    },
  };
}
