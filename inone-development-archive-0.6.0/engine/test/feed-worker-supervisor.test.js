import { test } from 'node:test';
import { spawn as nodeSpawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, chmod, readFile, rm, stat, writeFile } from 'node:fs/promises';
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
  const decoderEnvironment = run.args.flatMap((arg, index) => (
    arg === '--env' ? [run.args[index + 1]] : []
  ));
  assert.deepEqual(decoderEnvironment, [
    'INONE_FEED_JOB_ID=' + 'c'.repeat(32),
    'INONE_FEED_KIND=image',
  ], 'decoder receives only the opaque job ID and media kind, never host credentials or storage configuration');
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


test('hard deadline kills the detached Docker CLI process group and releases scratch state', async (t) => {
  const state = await fixture(t);
  let dockerRunChild;
  let scratchDir;
  let containerPresent = false;
  const spawn = (_executable, args, options) => {
    if (args[0] === 'run') {
      containerPresent = true;
      const cidFile = args[args.indexOf('--cidfile') + 1];
      const script = [
        "const fs = require('node:fs');",
        `fs.writeFileSync(${JSON.stringify(cidFile)}, ${JSON.stringify(containerId)});`,
        'process.stdin.resume();',
        `process.stdin.on('end', () => process.stdout.write(${JSON.stringify(JSON.stringify(manifest) + String.fromCharCode(10))}));`,
        'setInterval(() => {}, 1000);',
      ].join(' ');
      dockerRunChild = nodeSpawn(process.execPath, ['-e', script], options);
      return dockerRunChild;
    }

    const child = new EventEmitter();
    child.pid = 99_999_999;
    child.exitCode = null;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = (signalName) => {
      child.exitCode = 137;
      setImmediate(() => child.emit('close', null, signalName ?? 'SIGKILL'));
      return true;
    };
    setImmediate(() => {
      if (args[0] === 'rm') containerPresent = false;
      if (args[0] === 'inspect' && !containerPresent) {
        child.stdout.end();
        child.stderr.end('Error: No such object: ' + args[1] + '\\n');
        child.exitCode = 1;
        child.emit('close', 1, null);
        return;
      }
      if (args[0] === 'exec' && args[2] === '/bin/sh') child.stdout.end(bytes);
      else child.stdout.end();
      child.stderr.end();
      child.exitCode = 0;
      child.emit('close', 0, null);
    });
    return child;
  };

  const supervisor = createFeedWorkerSupervisor({
    ...state.config,
    timeoutMs: 2_000,
    spawn,
    onBeforeArtifactCopy: async (context) => { scratchDir = context.scratchDir; },
  });
  const startedAt = Date.now();
  await assert.rejects(
    () => supervisor.run({
      jobId: 'f'.repeat(32),
      kind: 'image',
      openInput: async () => Readable.from([Buffer.from('untrusted-source')]),
    }),
    /hard deadline exceeded/u,
  );

  assert.ok(dockerRunChild, 'Docker run process must have been spawned');
  assert.ok(dockerRunChild.signalCode, 'hard deadline must terminate the attached Docker CLI process');
  assert.ok(scratchDir, 'worker must have reached the artifact-copy handshake before timing out');
  await assert.rejects(() => stat(scratchDir), { code: 'ENOENT' });
  assert.ok(Date.now() - startedAt < 8_000, 'hard-timeout cleanup must remain bounded');
});

test('hard deadline drains a TERM-ignoring descendant after the Docker CLI leader exits', async (t) => {
  const state = await fixture(t);
  const pidFile = path.join(path.dirname(state.config.scratchRoot), 'descendant.pid');
  let dockerRunChild = null;

  const spawn = (_executable, args, options) => {
    if (args[0] === 'run') {
      const script = [
        "const { spawn } = require('node:child_process');",
        "const fs = require('node:fs');",
        "const child = spawn(process.execPath, ['-e', \"process.on('SIGTERM',()=>{});setInterval(()=>{},1000)\"], { stdio: 'ignore' });",
        "fs.writeFileSync(" + JSON.stringify(pidFile) + ", String(child.pid));",
        "process.on('SIGTERM', () => process.exit(0));",
        "process.stdin.resume();",
        "setInterval(() => {}, 1000);",
      ].join(' ');
      dockerRunChild = nodeSpawn(process.execPath, ['-e', script], options);
      return dockerRunChild;
    }

    const child = new EventEmitter();
    child.pid = process.pid + 100000;
    child.exitCode = null;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = (signalName) => {
      child.exitCode = 137;
      setImmediate(() => child.emit('close', null, signalName ?? 'SIGKILL'));
      return true;
    };
    setImmediate(() => {
      child.stdout.end();
      if (args[0] === 'inspect') {
        child.stderr.end('Error: No such object: ' + args.at(-1) + '\n');
        child.exitCode = 1;
        child.emit('close', 1, null);
        return;
      }
      child.stderr.end();
      child.exitCode = 0;
      child.emit('close', 0, null);
    });
    return child;
  };

  const supervisor = createFeedWorkerSupervisor({
    ...state.config,
    timeoutMs: 1_000,
    killGraceMs: 100,
    spawn,
  });
  await assert.rejects(
    () => supervisor.run({
      jobId: '9'.repeat(32),
      kind: 'image',
      openInput: async () => Readable.from([Buffer.from('untrusted-source')]),
    }),
    /hard deadline exceeded/u,
  );

  assert.ok(dockerRunChild, 'Docker CLI leader must have started');
  const descendantPid = Number(await readFile(pidFile, 'utf8'));
  assert.ok(Number.isSafeInteger(descendantPid) && descendantPid > 0);
  const deadline = Date.now() + 2_000;
  let descendantGone = false;
  while (Date.now() < deadline) {
    try {
      const raw = await readFile('/proc/' + descendantPid + '/stat', 'utf8');
      const closeParen = raw.lastIndexOf(')');
      const state = raw.slice(closeParen + 2).trim().split(/\s+/u)[0];
      if (state === 'Z' || state === 'X') {
        descendantGone = true;
        break;
      }
    } catch (error) {
      if (error?.code === 'ENOENT') {
        descendantGone = true;
        break;
      }
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.equal(descendantGone, true, 'TERM-ignoring Docker CLI descendant must be killed and reaped');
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
