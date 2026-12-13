// Object storage for opaque, client-encrypted file payloads.
// Buffer helpers remain for compatibility; streaming is the production transfer path.
import { createWriteStream } from 'node:fs';
import { mkdir, open, rename, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const OBJECT_KEY = /^[a-f0-9]{32}$/;

export function createMemoryObjectStore() {
  const objects = new Map();
  return {
    async put(key, bytes) {
      objects.set(key, Buffer.from(bytes));
    },
    async putStream(key, source, { transform = null } = {}) {
      const chunks = [];
      const sink = new Writable({
        write(chunk, _encoding, callback) {
          chunks.push(Buffer.from(chunk));
          callback();
        },
      });
      await pipeline(...(transform ? [source, transform, sink] : [source, sink]));
      const bytes = Buffer.concat(chunks);
      objects.set(key, bytes);
      return { size: bytes.length };
    },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? Buffer.from(bytes) : null;
    },
    getStream(key) {
      const bytes = objects.get(key);
      return bytes ? Readable.from([Buffer.from(bytes)]) : null;
    },
    async remove(key) {
      objects.delete(key);
    },
  };
}

/** Filesystem object store. Writes are isolated in unique temp files and published atomically. */
export function createFsObjectStore(dir) {
  const root = path.resolve(dir);
  const fileOf = (key) => {
    if (typeof key !== 'string' || !OBJECT_KEY.test(key)) throw new Error('object key must be a 32-character hex id');
    return path.join(root, key);
  };
  const syncDirectory = async () => {
    let directory;
    try {
      directory = await open(root, 'r');
      await directory.sync();
    } catch (error) {
      // Directory fsync is not supported by every platform/filesystem.
      if (!['EINVAL', 'ENOTSUP', 'EISDIR', 'EPERM'].includes(error.code)) throw error;
    } finally {
      await directory?.close().catch(() => {});
    }
  };
  return {
    root,
    async put(key, bytes) {
      const target = fileOf(key);
      await mkdir(root, { recursive: true, mode: 0o700 });
      const temp = `${target}.${randomBytes(8).toString('hex')}.tmp`;
      await writeFile(temp, bytes, { mode: 0o600, flag: 'wx' });
      await rename(temp, target);
      await syncDirectory();
    },
    async putStream(key, source, { transform = null } = {}) {
      const target = fileOf(key);
      await mkdir(root, { recursive: true, mode: 0o700 });
      const temp = `${target}.${randomBytes(8).toString('hex')}.tmp`;
      const handle = await open(temp, 'wx', 0o600);
      try {
        const sink = createWriteStream(temp, { fd: handle.fd, autoClose: false });
        await pipeline(...(transform ? [source, transform, sink] : [source, sink]));
        await handle.sync();
        await handle.close();
        await rename(temp, target);
        await syncDirectory();
        const published = await open(target, 'r');
        try {
          return { size: (await published.stat()).size };
        } finally {
          await published.close();
        }
      } catch (error) {
        await handle.close().catch(() => {});
        await rm(temp, { force: true }).catch(() => {});
        throw error;
      }
    },
    async get(key) {
      try {
        return await readFile(fileOf(key));
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async getStream(key) {
      let handle;
      try {
        handle = await open(fileOf(key), 'r');
        return handle.createReadStream();
      } catch (error) {
        await handle?.close().catch(() => {});
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async remove(key) {
      const target = fileOf(key);
      await rm(target, { force: true });
      // A process crash can leave the atomic-write staging file behind. Its
      // reservation remains charged until this same key-scoped cleanup confirms
      // that both the published object and any staging file are absent.
      const names = await readdir(root).catch((error) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
      const temporaryPattern = new RegExp(`^${key}\\.[a-f0-9]{16}\\.tmp// Object storage for opaque, client-encrypted file payloads.
// Buffer helpers remain for compatibility; streaming is the production transfer path.
import { createWriteStream } from 'node:fs';
import { mkdir, open, rename, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const OBJECT_KEY = /^[a-f0-9]{32}$/;

export function createMemoryObjectStore() {
  const objects = new Map();
  return {
    async put(key, bytes) {
      objects.set(key, Buffer.from(bytes));
    },
    async putStream(key, source, { transform = null } = {}) {
      const chunks = [];
      const sink = new Writable({
        write(chunk, _encoding, callback) {
          chunks.push(Buffer.from(chunk));
          callback();
        },
      });
      await pipeline(...(transform ? [source, transform, sink] : [source, sink]));
      const bytes = Buffer.concat(chunks);
      objects.set(key, bytes);
      return { size: bytes.length };
    },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? Buffer.from(bytes) : null;
    },
    getStream(key) {
      const bytes = objects.get(key);
      return bytes ? Readable.from([Buffer.from(bytes)]) : null;
    },
    async remove(key) {
      objects.delete(key);
    },
  };
}

/** Filesystem object store. Writes are isolated in unique temp files and published atomically. */
export function createFsObjectStore(dir) {
  const root = path.resolve(dir);
  const fileOf = (key) => {
    if (typeof key !== 'string' || !OBJECT_KEY.test(key)) throw new Error('object key must be a 32-character hex id');
    return path.join(root, key);
  };
  const syncDirectory = async () => {
    let directory;
    try {
      directory = await open(root, 'r');
      await directory.sync();
    } catch (error) {
      // Directory fsync is not supported by every platform/filesystem.
      if (!['EINVAL', 'ENOTSUP', 'EISDIR', 'EPERM'].includes(error.code)) throw error;
    } finally {
      await directory?.close().catch(() => {});
    }
  };
  return {
    root,
    async put(key, bytes) {
      const target = fileOf(key);
      await mkdir(root, { recursive: true, mode: 0o700 });
      const temp = `${target}.${randomBytes(8).toString('hex')}.tmp`;
      await writeFile(temp, bytes, { mode: 0o600, flag: 'wx' });
      await rename(temp, target);
      await syncDirectory();
    },
    async putStream(key, source, { transform = null } = {}) {
      const target = fileOf(key);
      await mkdir(root, { recursive: true, mode: 0o700 });
      const temp = `${target}.${randomBytes(8).toString('hex')}.tmp`;
      const handle = await open(temp, 'wx', 0o600);
      try {
        const sink = createWriteStream(temp, { fd: handle.fd, autoClose: false });
        await pipeline(...(transform ? [source, transform, sink] : [source, sink]));
        await handle.sync();
        await handle.close();
        await rename(temp, target);
        await syncDirectory();
        const published = await open(target, 'r');
        try {
          return { size: (await published.stat()).size };
        } finally {
          await published.close();
        }
      } catch (error) {
        await handle.close().catch(() => {});
        await rm(temp, { force: true }).catch(() => {});
        throw error;
      }
    },
    async get(key) {
      try {
        return await readFile(fileOf(key));
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async getStream(key) {
      let handle;
      try {
        handle = await open(fileOf(key), 'r');
        return handle.createReadStream();
      } catch (error) {
        await handle?.close().catch(() => {});
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
);
      for (const name of names) {
        if (temporaryPattern.test(name)) await rm(path.join(root, name), { force: true });
      }
      await syncDirectory();
    },
  };
}
