import { spawn } from 'node:child_process';
import { access, readFile, writeFile } from 'node:fs/promises';

const input = await new Promise((resolve, reject) => {
  let value = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => { value += chunk; });
  process.stdin.once('error', reject);
  process.stdin.once('end', () => {
    try { resolve(JSON.parse(value)); } catch (error) { reject(error); }
  });
});

const mode = input?.mode ?? 'normal';
const write = (stream, chunk) => new Promise((resolve) => stream.write(chunk, resolve));
const read = async (name) => {
  try { return (await readFile('/sys/fs/cgroup/' + name, 'utf8')).trim(); }
  catch (error) { return 'unavailable:' + error.code; }
};
const emitManifest = async () => write(process.stdout, JSON.stringify({
  version: 1,
  artifacts: [{ fileName: 'evidence.json' }, { fileName: 'result.bin' }],
}) + String.fromCharCode(10));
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
  const children = [];
  let spawnFailure = null;
  for (let i = 0; i < 256; i += 1) {
    try {
      const child = await new Promise((resolve, reject) => {
        const candidate = spawn('/bin/sleep', ['60'], { stdio: 'ignore' });
        candidate.once('spawn', () => resolve(candidate));
        candidate.once('error', reject);
      });
      children.push(child);
    } catch (error) {
      spawnFailure = error;
      break;
    }
  }
  const evidence = {
    mode,
    startedChildren: children.length,
    spawnFailure: spawnFailure?.code ?? spawnFailure?.message ?? null,
    pidsMax: await read('pids.max'),
    pidsCurrent: await read('pids.current'),
    pidsEvents: await read('pids.events'),
  };
  await writeFile('/work/evidence.json', JSON.stringify(evidence));
  for (const child of children) child.kill('SIGKILL');
  await Promise.all(children.map((child) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve();
    else child.once('close', resolve);
  })));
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
