import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Test-only process preload. Both npm test and npm run test:db use this
// environment; production start scripts never import this module.
const root = mkdtempSync(path.join(os.tmpdir(), 'inone-feed-enabled-test-'));
const chatFilesDirectory = path.join(root, 'chat-files');
const quarantineDirectory = path.join(root, 'feed-quarantine');
const outputDirectory = path.join(root, 'feed-output');

mkdirSync(chatFilesDirectory, { recursive: true, mode: 0o700 });
mkdirSync(quarantineDirectory, { recursive: true, mode: 0o700 });
mkdirSync(outputDirectory, { recursive: true, mode: 0o700 });

process.env.INONE_FEED_UPLOAD_ENABLED = 'true';
process.env.INONE_FEED_STORAGE_MAX_BYTES = '21474836480';
process.env.INONE_FEED_STORAGE_MIN_FREE_BYTES = '2147483648';
process.env.INONE_FILES_DIR = chatFilesDirectory;
process.env.INONE_FEED_QUARANTINE_DIR = quarantineDirectory;
process.env.INONE_FEED_OUTPUT_DIR = outputDirectory;
process.env.INONE_FEED_QUARANTINE_ENCRYPTION_KEYS = JSON.stringify({
  ci_feed_v1: '11'.repeat(32),
});
process.env.INONE_FEED_QUARANTINE_ACTIVE_KEY_ID = 'ci_feed_v1';
process.env.INONE_FEED_OUTPUT_ENCRYPTION_KEYS = JSON.stringify({
  ci_feed_output_v1: '22'.repeat(32),
});
process.env.INONE_FEED_OUTPUT_ACTIVE_KEY_ID = 'ci_feed_output_v1';

process.once('exit', () => {
  rmSync(root, { recursive: true, force: true });
});
