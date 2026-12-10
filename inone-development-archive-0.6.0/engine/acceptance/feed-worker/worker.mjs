import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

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
const read = async (name) => {
  try { return (await readFile('/sys/fs/cgroup/' + name, 'utf8')).trim(); }
  catch (error) { return 'unavailable:' + error.code; }
};

if (mode === 'malformed') {
  process.stdout.write('{"version":');
  process.exit(0);
}
if (mode === 'stdout-overflow') {
  process.stdout.write('x'.repeat(70 * 1024));
  process.exit(0);
}
if (mode === 'stderr-overflow') {
  process.stderr.write('x'.repeat(20 * 1024));
  process.stdout.write(JSON.stringify({ version: 1, artifacts: [{ fileName: 'evidence.json' }] }));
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
}
if (mode === 'oom') {
  const allocation = Buffer.alloc(256 * 1024 * 1024, 0x5a);
  await writeFile('/work/evidence.json', JSON.stringify({ mode, touchedBytes: allocation.length }));
}
if (mode === 'pids') {
  const children = [];
  for (let i = 0; i < 256; i += 1) {
    children.push(spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' }));
  }
  await writeFile('/work/evidence.json', JSON.stringify({ mode, attemptedChildren: children.length }));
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
process.stdout.write(JSON.stringify({
  version: 1,
  artifacts: [{ fileName: 'evidence.json' }, { fileName: 'result.bin' }],
}));
