import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, readFile, stat, writeFile } from 'node:fs/promises';

const inputBytes = await new Promise((resolve, reject) => {
  const chunks = [];
  process.stdin.on('data', (chunk) => { chunks.push(Buffer.from(chunk)); });
  process.stdin.once('error', reject);
  process.stdin.once('end', () => resolve(Buffer.concat(chunks)));
});

let input = null;
try { input = JSON.parse(inputBytes.toString('utf8')); } catch {}

const write = (stream, chunk) => new Promise((resolve) => stream.write(chunk, resolve));
const waitForCopyAck = async () => {
  const acknowledgementDeadline = Date.now() + 60_000;
  while (true) {
    try {
      await access('/work/.inone-feed-copy-complete');
      return;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      if (Date.now() >= acknowledgementDeadline) {
        throw new Error('Host did not acknowledge copied Feed worker artifacts');
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
};

const isAcceptanceInput = input && typeof input === 'object' && !Array.isArray(input)
  && typeof input.mode === 'string';
if (!isAcceptanceInput) {
  if (process.env.INONE_FEED_KIND !== 'image'
    || !/^[a-f0-9]{32}$/u.test(process.env.INONE_FEED_JOB_ID ?? '')) {
    throw new Error('Decoder did not receive the expected minimal job identity');
  }
  const forbiddenEnvironment = [
    'DATABASE_URL',
    'PGPASSWORD',
    'PGUSER',
    'PGHOST',
    'PGDATABASE',
    'PGOPTIONS',
    'PGPORT',
    'INONE_FILES_DIR',
    'INONE_FEED_QUARANTINE_DIR',
    'INONE_FEED_OUTPUT_DIR',
    'INONE_FEED_QUARANTINE_ENCRYPTION_KEYS',
    'INONE_FEED_OUTPUT_ENCRYPTION_KEYS',
    'INONE_FEED_QUARANTINE_ACTIVE_KEY_ID',
    'INONE_FEED_OUTPUT_ACTIVE_KEY_ID',
  ].filter((name) => process.env[name] !== undefined);
  if (forbiddenEnvironment.length > 0) {
    throw new Error('Host database, storage or encryption configuration reached the decoder container');
  }
  if (inputBytes.length === 0) throw new Error('Feed worker acceptance media input is empty');
  const sha256 = createHash('sha256').update(inputBytes).digest('hex');
  // This is a contract fixture, not a production decoder. Keep the input as
  // JPEG while emitting a real, tiny WebP derivative matching Feed policy.
  const outputBytes = Buffer.from(
    'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==',
    'base64',
  );
  const outputSha256 = createHash('sha256').update(outputBytes).digest('hex');
  await writeFile('/work/result.webp', outputBytes, { mode: 0o600 });
  const manifest = {
    version: 1,
    detectedContentType: 'image/jpeg',
    metadata: { width: 1, height: 1, frameCount: 1 },
    artifacts: [{
      variant: 'test',
      contentType: 'image/webp',
      fileName: 'result.webp',
      byteLength: outputBytes.length,
      sha256: outputSha256,
      width: 1,
      height: 1,
      durationMs: null,
    }],
  };
  await write(process.stdout, JSON.stringify(manifest) + String.fromCharCode(10));
  await waitForCopyAck();
  process.exit(0);
}

const mode = input.mode;
const read = async (name) => {
  try { return (await readFile('/sys/fs/cgroup/' + name, 'utf8')).trim(); }
  catch (error) { return 'unavailable:' + error.code; }
};
const emitManifest = async () => write(process.stdout, JSON.stringify({
  version: 1,
  artifacts: [{ fileName: 'evidence.json' }, { fileName: 'result.bin' }],
}) + String.fromCharCode(10));

if (mode === 'malformed') {
  await write(process.stdout, '{"version":');
  process.exit(0);
}
if (mode === 'stdout-overflow') {
  await write(process.stdout, 'x'.repeat(70 * 1024));
  process.exit(0);
}
if (mode === 'stderr-overflow') {
  await write(process.stderr, 'x'.repeat(20 * 1024));
  process.exit(0);
}
if (mode === 'hang') {
  process.on('SIGTERM', () => {});
  const child = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"], {
    detached: false, stdio: 'ignore',
  });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', reject);
  });
  const evidence = {
    mode,
    pid: process.pid,
    childPid: child.pid,
    memoryMax: await read('memory.max'),
    cpuMax: await read('cpu.max'),
    pidsMax: await read('pids.max'),
    memoryCurrent: await read('memory.current'),
    pidsCurrent: await read('pids.current'),
  };
  await writeFile('/work/evidence.json', JSON.stringify(evidence));
  setInterval(() => {}, 1000);
  await new Promise(() => {});
}
if (mode === 'oom') {
  const child = spawn(process.execPath, [
    '-e',
    "Buffer.alloc(256 * 1024 * 1024, 0x5a);setInterval(()=>{},1000)",
  ], { stdio: 'ignore' });
  const childResult = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  const evidence = {
    mode,
    childPid: child.pid,
    childExitCode: childResult.code,
    childSignal: childResult.signal,
    memoryMax: await read('memory.max'),
    memoryEvents: await read('memory.events'),
  };
  await writeFile('/work/evidence.json', JSON.stringify(evidence));
  await writeFile('/work/result.bin', Buffer.from('inone-feed-acceptance-only'));
  await emitManifest();
  await waitForCopyAck();
  process.exit(0);
}
if (mode === 'pids') {
  const script = [
    "pids=''",
    "trap 'kill -KILL $pids 2>/dev/null; wait 2>/dev/null' EXIT",
    'i=0',
    'while [ "$i" -lt 256 ]; do',
    '  /bin/sleep 60 &',
    '  pid=$!',
    '  if [ -z "$pid" ]; then break; fi',
    '  pids="$pids $pid"',
    '  printf "%s\\n" "$pid" >> /work/pids.children',
    '  i=$((i + 1))',
    '  IFS= read -r current < /sys/fs/cgroup/pids.current',
    '  printf "%s\\n" "$current" > /work/pids.current-at-limit',
    'done',
    'printf "%s\\n" "$i" > /work/pids.started',
    'kill -KILL $pids 2>/dev/null || true',
    'wait 2>/dev/null || true',
  ].join(String.fromCharCode(10));
  const shell = spawn('/bin/sh', ['-c', script], { stdio: ['ignore', 'ignore', 'pipe'] });
  let shellStderr = '';
  shell.stderr.setEncoding('utf8');
  shell.stderr.on('data', (chunk) => { shellStderr += chunk; });
  const shellResult = await new Promise((resolve, reject) => {
    shell.once('error', reject);
    shell.once('close', (code, signal) => resolve({ code, signal }));
  });
  let childPidText = '';
  let currentAtLimit = 'unavailable';
  try { childPidText = await readFile('/work/pids.children', 'utf8'); } catch {}
  try { currentAtLimit = (await readFile('/work/pids.current-at-limit', 'utf8')).trim(); } catch {}
  const childPids = childPidText.split(String.fromCharCode(10)).map(Number).filter((pid) => Number.isSafeInteger(pid) && pid > 0);
  for (const pid of childPids) {
    try { process.kill(pid, 'SIGKILL'); } catch {}
  }
  const childCleanupDeadline = Date.now() + 5_000;
  let remainingChildren = childPids.length;
  while (Date.now() < childCleanupDeadline) {
    remainingChildren = 0;
    for (const pid of childPids) {
      try { await stat('/proc/' + pid); remainingChildren += 1; }
      catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    if (remainingChildren === 0) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const evidence = {
    mode,
    startedChildren: childPids.length,
    shellExitCode: shellResult.code,
    shellSignal: shellResult.signal,
    shellStderr,
    pidsMax: await read('pids.max'),
    pidsCurrentAtLimit: currentAtLimit,
    pidsEvents: await read('pids.events'),
    remainingChildren,
  };
  if (remainingChildren !== 0) throw new Error('PID exhaustion child processes could not be cleaned up');
  await writeFile('/work/evidence.json', JSON.stringify(evidence));
  await writeFile('/work/result.bin', Buffer.from('inone-feed-acceptance-only'));
  await emitManifest();
  await waitForCopyAck();
  process.exit(0);
}
if (mode !== 'normal' && mode !== 'oom' && mode !== 'pids') {
  throw new Error('Unsupported acceptance mode');
}

const evidence = {
  mode,
  pid: process.pid,
  memoryMax: await read('memory.max'),
  cpuMax: await read('cpu.max'),
  pidsMax: await read('pids.max'),
  memoryCurrent: await read('memory.current'),
  pidsCurrent: await read('pids.current'),
};
await writeFile('/work/evidence.json', JSON.stringify(evidence));
await writeFile('/work/result.bin', Buffer.from('inone-feed-acceptance-only'));
await emitManifest();
await waitForCopyAck();
