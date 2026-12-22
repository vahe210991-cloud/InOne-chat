import { chmod, lstat, mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';

import { createFeedFsObjectStore } from './feed-object-store.js';
import { createEncryptedFeedObjectStore } from './feed-encrypted-object-store.js';
import { createFeedEncryptionKeyProvider } from './feed-key-provider.js';

function isSameOrWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (
    relative !== '..'
    && !relative.startsWith('..' + path.sep)
    && !path.isAbsolute(relative)
  );
}

async function resolveRealPath(candidate) {
  let current = path.resolve(candidate);
  const missingSegments = [];
  while (true) {
    try {
      await lstat(current);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      missingSegments.push(path.basename(current));
      current = parent;
      continue;
    }
    const resolved = await realpath(current);
    return path.resolve(resolved, ...missingSegments.reverse());
  }
}

async function rejectFeedRootSymlink(directory) {
  try {
    const info = await lstat(directory);
    if (info.isSymbolicLink()) {
      throw new Error('Feed object-store root must not be a symlink');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function validateDirectories(feedDirectory, chatFilesDirectory) {
  if (typeof feedDirectory !== 'string' || !path.isAbsolute(feedDirectory)) {
    throw new TypeError('INONE_FEED_FILES_DIR must be an absolute path');
  }
  if (typeof chatFilesDirectory !== 'string' || !path.isAbsolute(chatFilesDirectory)) {
    throw new TypeError('INONE_FILES_DIR must be an absolute path');
  }

  const feedRoot = path.resolve(feedDirectory);
  const chatRoot = path.resolve(chatFilesDirectory);
  if (isSameOrWithin(feedRoot, chatRoot) || isSameOrWithin(chatRoot, feedRoot)) {
    throw new Error('Feed and chat object stores must use non-overlapping directories');
  }

  await rejectFeedRootSymlink(feedRoot);
  const [realFeedRoot, realChatRoot] = await Promise.all([
    resolveRealPath(feedRoot),
    resolveRealPath(chatRoot),
  ]);
  if (isSameOrWithin(realFeedRoot, realChatRoot) || isSameOrWithin(realChatRoot, realFeedRoot)) {
    throw new Error('Feed and chat object stores must use non-overlapping directories');
  }
  return realFeedRoot;
}

async function validateDisjointRoots(directories) {
  const roots = await Promise.all(directories.map(async (directory, index) => {
    if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
      throw new TypeError('Feed quarantine, output and chat directories must be absolute paths');
    }
    if (index < 2) await rejectFeedRootSymlink(path.resolve(directory));
    return resolveRealPath(directory);
  }));
  for (let left = 0; left < roots.length; left += 1) {
    for (let right = left + 1; right < roots.length; right += 1) {
      if (isSameOrWithin(roots[left], roots[right])
        || isSameOrWithin(roots[right], roots[left])) {
        throw new Error('Feed quarantine, output and chat stores must use pairwise non-overlapping directories');
      }
    }
  }
}

/**
 * Creates the isolated, encrypted Feed object store.
 *
 * Configuration is injected by the caller so this primitive can be reviewed
 * independently from shared server startup/configuration changes. The caller
 * must invoke dispose() during graceful shutdown.
 */
export async function createFeedObjectStore({
  feedDirectory,
  chatFilesDirectory,
  keyringJson,
  activeKeyId,
  chunkBytes,
}) {
  // Parse and validate all key material before touching the filesystem.
  const keyProvider = createFeedEncryptionKeyProvider({ keyringJson, activeKeyId });
  try {
    const root = await validateDirectories(feedDirectory, chatFilesDirectory);
    await mkdir(root, { recursive: true, mode: 0o700 });
    const info = await lstat(root);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error('Feed object-store root must be a real directory, not a symlink');
    }
    await chmod(root, 0o700);

    const privateStore = createFeedFsObjectStore(root);
    const objectStore = createEncryptedFeedObjectStore(
      privateStore,
      keyProvider,
      chunkBytes === undefined ? {} : { chunkBytes },
    );
    return {
      objectStore,
      dispose() {
        keyProvider.dispose();
      },
    };
  } catch (error) {
    keyProvider.dispose();
    throw error;
  }
}


function validateDisjointRoots(directories) {
  const roots = directories.map((directory) => {
    if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
      throw new TypeError('Feed quarantine, output and chat directories must be absolute paths');
    }
    return path.resolve(directory);
  });
  for (let left = 0; left < roots.length; left += 1) {
    for (let right = left + 1; right < roots.length; right += 1) {
      if (isSameOrWithin(roots[left], roots[right])
        || isSameOrWithin(roots[right], roots[left])) {
        throw new Error('Feed quarantine, output and chat stores must use pairwise non-overlapping directories');
      }
    }
  }
}

/**
 * Creates independent encrypted Feed quarantine and final-output stores.
 * Each store has its own root and keyring; neither can overlap chat storage.
 * This factory is intentionally not wired into shared server startup.
 */
export async function createFeedObjectStores({
  quarantineDirectory,
  outputDirectory,
  chatFilesDirectory,
  quarantineKeyringJson,
  quarantineActiveKeyId,
  outputKeyringJson,
  outputActiveKeyId,
  quarantineChunkBytes,
  outputChunkBytes,
}) {
  await validateDisjointRoots([quarantineDirectory, outputDirectory, chatFilesDirectory]);

  let quarantine;
  let output;
  try {
    quarantine = await createFeedObjectStore({
      feedDirectory: quarantineDirectory,
      chatFilesDirectory,
      keyringJson: quarantineKeyringJson,
      activeKeyId: quarantineActiveKeyId,
      chunkBytes: quarantineChunkBytes,
    });
    output = await createFeedObjectStore({
      feedDirectory: outputDirectory,
      chatFilesDirectory,
      keyringJson: outputKeyringJson,
      activeKeyId: outputActiveKeyId,
      chunkBytes: outputChunkBytes,
    });
    return Object.freeze({
      quarantineStore: quarantine.objectStore,
      outputStore: output.objectStore,
      dispose() {
        output.dispose();
        quarantine.dispose();
      },
    });
  } catch (error) {
    output?.dispose();
    quarantine?.dispose();
    throw error;
  }
}
