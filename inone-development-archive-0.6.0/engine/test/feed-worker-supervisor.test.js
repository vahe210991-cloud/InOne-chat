import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, chmod, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable, Writable } from 'node:stream';

import { createFeedWorkerSupervisor } from '../src/feed-worker-supervisor.js';

const bytes = Buffer.from('validated-worker-preview');
const digest = createHash('sha256').update(bytes).digest('hex');
const containerId = 'a'.repeat(64);
const manifest = {
  version: 1,
  detectedContentType: 'image/png',
  metadata: { width: 1, height: 1, frameCount: 1 },
  artifacts: [{
    variant: 'preview',
    contentType: 'image/webp',
    fileName: 'preview.webp',
    byteLength: bytes.length,
    sha256: digest,
    width: 1,
    height: 1,
    durationMs: null,
  }],
};

function fakeDockerSpawn(calls) {
  let workerChild = null;
  return (executable, args, options) => {
    calls.push({ executable, args: [...args], options });
    const child = new EventEmitter();
    child.pid = process.pid;
    child.exitCode = null;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => {
      child.exitCode = 137;
      setImmediate(() => child.emit('close', null, 'SIGKILL'));
      return true;
    };

    if (args[0] === 'run') {
      workerChild = child;
      child.stdin = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
      child.stdin.once('finish', async () => {
        const cidIndex = args.indexOf('--cidfile');
        await writeFile(args[cidIndex + 1], containerId);
        child.stdout.write(JSON.stringify(manifest) + '\n');
      });
    } else {
      setImmediate(async () => {
        if (args[0] === 'exec' && args[2] === '/bin/sh') {
          assert.equal(args[5], 'inone-feed-copy');
          assert.equal(args[6], '/work/preview.webp');
          child.stdout.end(bytes);
        }
        if (args[0] === 'exec' && args[2] === '/bin/touch') {
          assert.equal(args[3], '/work/.inone-feed-copy-complete');
          workerChild.stdout.end();
          workerChild.stderr.end();
          workerChild.exitCode = 0;
          workerChild.emit('close', 0, null);
        }
        child.stderr.end();
        child.exitCode = 0;
        child.emit('close', 0, null);
      });
    }
    return child;
  };
}

async function fixture(t) {
  const root = await mkdtemp(path.join('/dev/shm', 'inone-feed-supervisor-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scratchRoot = path.join(root, 'scratch');
  await mkdir(scratchRoot, { mode: 0o2770 });
  await chmod(scratchRoot, 0o2770);
  const controllersPath = path.join(root, 'cgroup.controllers');
  await writeFile(controllersPath, 'cpu memory pids io');
  const calls = [];
  const config = {
    image: `registry.example/inone/feed-worker@sha256:${'b'.repeat(64)}`,
    scratchRoot,
    uid: Math.max(1, process.getuid()),
    gid: Math.max(1, process.getgid()),
    memoryBytes: 256 * 1024 * 1024,
    pidsLimit: 32,
    nofile: 64,
    scratchBytes: 8 * 1024 * 1024,
    cpus: 1,
    timeoutMs: 5000,
    killGraceMs: 100,
    dockerPath: '/usr/bin/docker',
    cgroupControllersPath: controllersPath,
    spawn: fakeDockerSpawn(calls),
  };
  return { config, calls, controllersPath };
}

test('Docker supervisor applies isolation flags and copies only manifest-listed candidates', async (t) => {
  const state = await fixture(t);
  const supervisor = createFeedWorkerSupervisor(state.config);
  const result = await supervisor.run({
    jobId: 'c'.repeat(32),
    kind: 'image',
    openInput: async () => Readable.from([Buffer.from('untrusted-source')]),
  });

  assert.equal(result.manifest.version, 1);
  assert.equal(result.elapsedMs >= 0, true);
  assert.equal(result.dockerCliProcessGroupDrained, true);
  const run = state.calls.find((call) => call.args[0] === 'run');
  assert.ok(run);
  for (const flag of [
    '--network=none',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges:true',
    '--pids-limit',
    '--memory',
    '--memory-swap',
    '--cpus',
    '--ulimit',
    '--user',
  ]) assert.ok(run.args.includes(flag), `missing Docker isolation flag: ${flag}`);
  assert.equal(run.args.includes('--privileged'), false);
  assert.equal(run.args.includes('--network=host'), false);

  const copies = state.calls.filter((call) => call.args[0] === 'exec' && call.args[2] === '/bin/sh');
  assert.equal(copies.length, 1);
  assert.equal(copies[0].args[6], '/work/preview.webp');
  const copyAck = state.calls.find((call) => call.args[0] === 'exec' && call.args[2] === '/bin/touch');
  assert.ok(copyAck, 'supervisor must acknowledge the copied artifacts before worker exit');
  assert.ok(state.calls.indexOf(copies[0]) < state.calls.indexOf(copyAck));
  const copied = path.join(result.scratchDir, 'preview.webp');
  assert.deepEqual(await readFile(copied), bytes);
  await result.cleanup();
});

test('Docker supervisor refuses a host without required cgroup v2 controllers before spawning Docker', async (t) => {
  const state = await fixture(t);
  await writeFile(state.controllersPath, 'cpu memory');
  const supervisor = createFeedWorkerSupervisor(state.config);

  await assert.rejects(
    () => supervisor.run({
      jobId: 'd'.repeat(32),
      kind: 'image',
      openInput: async () => Readable.from([Buffer.from('untrusted-source')]),
    }),
    /requires cgroup v2 pids controller/u,
  );
  assert.equal(state.calls.length, 0);
});

test('Docker supervisor rejects unsafe configuration before any process is started', async (t) => {
  const state = await fixture(t);
  assert.throws(
    () => createFeedWorkerSupervisor({ ...state.config, image: 'registry.example/worker:latest' }),
    /pinned by sha256 digest/u,
  );
  assert.doesNotThrow(() => createFeedWorkerSupervisor({
    ...state.config,
    image: `sha256:${'c'.repeat(64)}`,
  }));
  assert.throws(
    () => createFeedWorkerSupervisor({ ...state.config, cpus: 0 }),
    /cpus must be a finite value/u,
  );
  assert.equal(state.calls.length, 0);
});


test('Docker supervisor refuses host scratch outside a bounded tmpfs before spawning Docker', async (t) => {
  const state = await fixture(t);
  const diskRoot = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-disk-scratch-'));
  t.after(() => rm(diskRoot, { recursive: true, force: true }));
  const scratchRoot = path.join(diskRoot, 'scratch');
  await mkdir(scratchRoot, { mode: 0o2770 });
  await chmod(scratchRoot, 0o2770);
  const supervisor = createFeedWorkerSupervisor({ ...state.config, scratchRoot });

  await assert.rejects(
    () => supervisor.run({
      jobId: 'e'.repeat(32),
      kind: 'image',
      openInput: async () => Readable.from([Buffer.from('untrusted-source')]),
    }),
    /scratchRoot must reside on a dedicated, size- and inode-bounded tmpfs mount/u,
  );
  assert.equal(state.calls.length, 0);
});
