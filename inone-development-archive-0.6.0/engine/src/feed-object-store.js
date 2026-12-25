// Feed-only filesystem object store with atomic create-if-absent publication.
// The shared chat object store deliberately keeps its existing overwrite semantics.
import { constants as fsConstants, createWriteStream } from 'node:fs';
import { link, mkdir, open, rm } from 'node:fs/promises';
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

  const unsafeObjectError = (cause) => {
    const error = new Error('Feed object must be a private regular file with a single hard link', { cause });
    error.code = 'FEED_OBJECT_UNSAFE';
    return error;
  };

  const openObject = async (key) => {
    let handle;
    try {
      const flags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0);
      handle = await open(fileOf(key), flags);
      const info = await handle.stat();
      if (!info.isFile() || info.nlink !== 1) {
        throw unsafeObjectError();
      }
      return handle;
    } catch (error) {
      await handle?.close().catch(() => {});
      if (error.code === 'ELOOP') throw unsafeObjectError(error);
      throw error;
    }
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

      const stored = await openObject(key);
      try {
        return { size: (await stored.stat()).size };
      } finally {
        await stored.close();
      }
    } catch (error) {
      const cleanupErrors = [];
      await handle.close().catch((cleanupError) => {
        // pipeline() may already have closed the descriptor supplied to the
        // write stream. EBADF therefore means the descriptor is already closed,
        // not that temporary-file cleanup leaked an open handle.
        if (cleanupError.code !== 'EBADF') cleanupErrors.push(cleanupError);
      });
      await rm(temporary, { force: true }).catch((cleanupError) => cleanupErrors.push(cleanupError));

      let primaryError = error;
      if (published) {
        await syncDirectory().catch((cleanupError) => cleanupErrors.push(cleanupError));
        primaryError = new Error(
          'Feed object was published but post-publication confirmation failed',
          { cause: error },
        );
        primaryError.code = 'FEED_OBJECT_PUBLISHED';
      } else if (error.code === 'EEXIST') {
        primaryError = new Error('Feed object already exists; refusing to overwrite it', { cause: error });
        primaryError.code = 'FEED_OBJECT_EXISTS';
      }

      if (cleanupErrors.length) {
        const aggregate = new AggregateError(
          [primaryError, ...cleanupErrors],
          'Feed object write failed and temporary-file cleanup was incomplete',
        );
        aggregate.code = primaryError.code;
        throw aggregate;
      }
      throw primaryError;
    }
  };

  return {
    root,
    async put(key, bytes) {
      return putStream(key, Readable.from([Buffer.from(bytes)]));
    },
    putStream,
    async get(key) {
      let handle;
      try {
        handle = await openObject(key);
        return await handle.readFile();
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      } finally {
        await handle?.close().catch(() => {});
      }
    },
    async getStream(key, { signal } = {}) {
      let handle;
      try {
        handle = await openObject(key);
        return handle.createReadStream({ signal });
      } catch (error) {
        await handle?.close().catch(() => {});
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async remove(key) {
      let handle;
      try {
        handle = await openObject(key);
      } catch (error) {
        if (error.code === 'ENOENT') return;
        throw error;
      }
      await handle.close();
      await rm(fileOf(key), { force: true });
      await syncDirectory();
    },
  };
}
