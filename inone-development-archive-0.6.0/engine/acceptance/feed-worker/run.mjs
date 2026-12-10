import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createFeedWorkerSupervisor } from '../../src/feed-worker-supervisor.js';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Required environment variable ${name} is missing`);
  return value;
};
const image = required('FEED_ACCEPTANCE_IMAGE');
const dockerPath = required('FEED_ACCEPTANCE_DOCKER');
const scratchRoot = required('FEED_ACCEPTANCE_SCRATCH_ROOT');
const evidenceRoot = required('FEED_ACCEPTANCE_EVIDENCE_DIR');
const uid = Number(required('FEED_ACCEPTANCE_UID'));
const gid = Number(required('FEED_ACCEPTANCE_GID'));
if (!/^(?:.+@sha256:|sha256:)[a-f0-9]{64}$/u.test(image)) throw new Error('FEED_ACCEPTANCE_IMAGE must be an immutable digest reference or local image ID');
if (!path.isAbsolute(dockerPath) || !path.isAbsolute(scratchRoot) || !path.isAbsolute(evidenceRoot)) {
  throw new Error('Docker, scratch and evidence paths must be absolute');
}
if (process.platform !== 'linux' || process.getuid?.() !== 0) {
  throw new Error('Acceptance driver must run as root on an isolated Linux host');
}
if (!Number.isSafeInteger(uid) || uid <= 0 || !Number.isSafeInteger(gid) || gid <= 0) {
  throw new Error('Acceptance worker UID/GID must be positive non-zero integers');
}

const docker = (args, options = {}) => execFileSync(dockerPath, args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options,
}).trim();
const controllersPath = '/sys/fs/cgroup/cgroup.controllers';
const controllers = (await readFile(controllersPath, 'utf8')).trim().split(/\s+/u);
for (const controller of ['cpu', 'memory', 'pids']) {
  if (!controllers.includes(controller)) throw new Error(`Host cgroup v2 controller ${controller} is unavailable`);
}
const info = JSON.parse(docker(['info', '--format', '{{json .}}']));
if (String(info.CgroupVersion) !== '2') throw new Error('Docker is not using cgroup v2');
const scratchStat = await stat(scratchRoot);
if (!scratchStat.isDirectory() || scratchStat.gid !== gid
  || (scratchStat.mode & 0o2000) === 0 || (scratchStat.mode & 0o007) !== 0) {
  throw new Error('Scratch root must be a private setgid directory owned by the configured worker group');
}
docker(['image', 'inspect', image, '--format', '{{.Id}}']);

await mkdir(evidenceRoot, { recursive: false, mode: 0o700 });
const metadata = {
  startedAt: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  kernel: dockerPath ? execFileSync('uname', ['-a'], { encoding: 'utf8' }).trim() : 'unknown',
  dockerVersion: docker(['version', '--format', '{{.Server.Version}}']),
  dockerCgroupVersion: info.CgroupVersion,
  controllers,
  image,
  imageId: docker(['image', 'inspect', image, '--format', '{{.Id}}']),
  uid, gid, scratchRoot,
};
await writeFile(path.join(evidenceRoot, 'host.json'), JSON.stringify(metadata, null, 2));

const processGroupSnapshot = async (leaderPid) => {
  if (!Number.isSafeInteger(leaderPid) || leaderPid <= 0) return [];
  const entries = await readdir('/proc');
  const members = [];
  for (const entry of entries) {
    if (!/^\d+$/u.test(entry)) continue;
    try {
      const raw = await readFile(`/proc/${entry}/stat`, 'utf8');
      const closeParen = raw.lastIndexOf(')');
      if (closeParen < 0) continue;
      const fields = raw.slice(closeParen + 2).trim().split(/\s+/u);
      if (Number(fields[2]) === leaderPid) members.push({ pid: Number(entry), state: fields[0] });
    } catch {}
  }
  return members;
};
const captureDockerDiagnostic = (args) => {
  try {
    return {
      ok: true,
      stdout: execFileSync(dockerPath, args, {
        encoding: 'utf8',
        timeout: 5000,
        maxBuffer: 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    };
  } catch (error) {
    return {
      ok: false,
      code: error?.status ?? null,
      signal: error?.signal ?? null,
      message: error?.message ?? String(error),
      stdout: String(error?.stdout ?? ''),
      stderr: String(error?.stderr ?? ''),
    };
  }
};

const supervisor = createFeedWorkerSupervisor({
  image,
  dockerPath,
  scratchRoot,
  uid,
  gid,
  memoryBytes: 128 * 1024 * 1024,
  pidsLimit: 64,
  nofile: 128,
  scratchBytes: 16 * 1024 * 1024,
  cpus: 1,
  timeoutMs: 30_000,
  killGraceMs: 500,
  onFailureDiagnostics: async (context) => {
    const target = context.containerId || context.containerName;
    const diagnostics = {
      capturedAt: new Date().toISOString(),
      primaryError: context.error,
      container: {
        id: context.containerId ?? null,
        name: context.containerName,
        cidFile: context.cidFile ?? null,
        scratchDir: context.scratchDir ?? null,
      },
      dockerCli: context.dockerCli,
      workerStdout: context.workerStdout,
      workerStderr: context.workerStderr,
      processGroup: await processGroupSnapshot(context.dockerCli?.pid ?? 0),
      commands: {
        inspect: captureDockerDiagnostic(['inspect', target]),
        logs: captureDockerDiagnostic(['logs', target]),
        workListing: captureDockerDiagnostic(['exec', target, 'ls', '-la', '/work']),
        workerIdentity: captureDockerDiagnostic(['exec', '--user', `${uid}:${gid}`, target, 'id']),
        evidenceStat: captureDockerDiagnostic(['exec', target, 'stat', '/work/evidence.json']),
        resultStat: captureDockerDiagnostic(['exec', target, 'stat', '/work/result.bin']),
      },
    };
    await writeFile(path.join(evidenceRoot, 'failure-diagnostics.json'), JSON.stringify(diagnostics, null, 2));
  },
});
const jobId = () => randomBytes(16).toString('hex');
const inputFor = (mode) => Readable.from([Buffer.from(JSON.stringify({ mode }))]);
const nameFor = (id) => `inone-feed-${id}`;
const containerInspect = (name) => JSON.parse(docker(['inspect', name]))[0];
const isContainerNotFound = (error) => /no such (?:object|container)/iu.test(
  String(error?.stderr ?? error?.message ?? ''),
);
const missingContainerEvidence = (name) => {
  try { docker(['inspect', name]); return null; }
  catch (error) {
    if (isContainerNotFound(error)) return String(error?.stderr ?? error?.message ?? '');
    throw error;
  }
};
const absent = (name) => missingContainerEvidence(name) !== null;
const waitForContainer = async (name) => {
  const deadline = Date.now() + 15_000;
  let lastState = null;
  while (Date.now() < deadline) {
    try {
      const inspected = containerInspect(name);
      lastState = inspected.State ?? null;
      if (inspected.State?.Running === true
        && Number.isSafeInteger(inspected.State.Pid) && inspected.State.Pid > 0) {
        return inspected;
      }
      if (['exited', 'dead'].includes(inspected.State?.Status)) {
        throw new Error(`Container exited before entering running state: ${name} ${JSON.stringify(lastState)}`);
      }
    } catch (error) {
      if (!isContainerNotFound(error)) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Container did not enter running state: ${name} ${JSON.stringify(lastState)}`);
};
const assertAbsent = async (name) => {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline && !absent(name)) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const evidence = missingContainerEvidence(name);
  if (evidence === null) throw new Error(`Container remains after supervisor rejection: ${name}`);
  return evidence;
};
const snapshotRoot = async () => (await readdir(scratchRoot)).sort();
if ((await snapshotRoot()).length !== 0) {
  throw new Error('Scratch root must be empty before the acceptance run');
}
const evidenceRelative = path.relative(scratchRoot, evidenceRoot);
if (evidenceRelative === '' || (!evidenceRelative.startsWith('..') && !path.isAbsolute(evidenceRelative))) {
  throw new Error('Evidence directory must be outside the scratch root');
}
const assertRejectedAndClean = async (mode, evidenceName = mode) => {
  const id = jobId();
  const name = nameFor(id);
  const before = await snapshotRoot();
  let rejection;
  try {
    await supervisor.run({ jobId: id, kind: 'image', openInput: () => inputFor(mode) });
  } catch (error) { rejection = error; }
  if (!rejection) throw new Error(`Expected mode ${mode} to reject`);
  const containerNotFound = await assertAbsent(name);
  const after = await snapshotRoot();
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error(`Scratch root changed after failed mode ${mode}: ${JSON.stringify({ before, after })}`);
  }
  await writeFile(path.join(evidenceRoot, `${evidenceName}.json`), JSON.stringify({
    mode, rejected: true, error: rejection.message,
    aggregateErrors: rejection.errors?.map((item) => item.message) ?? [],
    containerAbsent: true, containerNotFound, scratchRootUnchanged: true,
  }, null, 2));
};

const normalId = jobId();
const normal = await supervisor.run({
  jobId: normalId, kind: 'image', openInput: () => inputFor('normal'),
});
try {
  const evidence = JSON.parse(await readFile(path.join(normal.scratchDir, 'evidence.json'), 'utf8'));
  const artifact = await readFile(path.join(normal.scratchDir, 'result.bin'));
  if (!evidence.memoryMax || !evidence.cpuMax || !evidence.pidsMax
    || artifact.toString() !== 'inone-feed-acceptance-only') {
    throw new Error('Normal worker did not return expected resource evidence and artifact');
  }
  await writeFile(path.join(evidenceRoot, 'normal.json'), JSON.stringify({
    manifest: normal.manifest,
    cgroup: evidence,
    artifactBytes: artifact.length,
    elapsedMs: normal.elapsedMs,
  }, null, 2));
} finally {
  await normal.cleanup();
}
if ((await snapshotRoot()).length !== 0) throw new Error('Scratch root is not empty after successful cleanup');

for (const mode of ['malformed', 'stdout-overflow', 'stderr-overflow']) {
  await assertRejectedAndClean(mode);
}

// Exercise cancellation with a worker and a child process that deliberately ignore TERM.
const cancelId = jobId();
const cancelName = nameFor(cancelId);
const cancelScratchBefore = await snapshotRoot();
const cancelController = new AbortController();
const cancelPromise = supervisor.run({
  jobId: cancelId,
  kind: 'image',
  openInput: () => inputFor('hang'),
  signal: cancelController.signal,
});
const running = await waitForContainer(cancelName);
const hostPid = running.State.Pid;
if (!Number.isSafeInteger(hostPid) || hostPid <= 0) throw new Error('Docker did not expose a valid container host PID');
const cgroupEntry = (await readFile(`/proc/${hostPid}/cgroup`, 'utf8')).split('\n').find((line) => line.startsWith('0::'));
if (!cgroupEntry) throw new Error('Container host PID is not attached to a unified cgroup');
const cgroupPath = cgroupEntry.slice(3);
const cgroupDir = path.join('/sys/fs/cgroup', cgroupPath);
const cgroupProcs = (await readFile(path.join(cgroupDir, 'cgroup.procs'), 'utf8'))
  .trim().split(/\s+/u).filter(Boolean).map(Number);
const inspectBefore = running;
const workerEvidencePath = path.join(evidenceRoot, 'cancel-worker.json');
const workerEvidence = JSON.parse(docker(['exec', cancelName, 'cat', '/work/evidence.json']));
await writeFile(workerEvidencePath, JSON.stringify(workerEvidence, null, 2));
await writeFile(path.join(evidenceRoot, 'cancel-before.json'), JSON.stringify({
  inspect: inspectBefore,
  hostPid,
  cgroupPath,
  cgroupProcs,
  worker: workerEvidence,
}, null, 2));
cancelController.abort(new Error('acceptance external cancellation'));
let cancelError;
try { await cancelPromise; } catch (error) { cancelError = error; }
if (!cancelError) throw new Error('Cancellation scenario unexpectedly resolved successfully');
const cancelContainerNotFound = await assertAbsent(cancelName);
const cancelScratchAfter = await snapshotRoot();
if (JSON.stringify(cancelScratchBefore) !== JSON.stringify(cancelScratchAfter)) {
  throw new Error('Scratch root changed after external cancellation');
}
const cgroupGoneDeadline = Date.now() + 10_000;
while (Date.now() < cgroupGoneDeadline) {
  try { await stat(cgroupDir); await new Promise((resolve) => setTimeout(resolve, 100)); }
  catch { break; }
}
let cgroupStillExists = true;
try { await stat(cgroupDir); } catch { cgroupStillExists = false; }
const remainingPids = [];
for (const pid of cgroupProcs) {
  try { await stat(`/proc/${pid}`); remainingPids.push(pid); } catch {}
}
if (cgroupStillExists || remainingPids.length) {
  throw new Error(`Cancellation cleanup incomplete: cgroupStillExists=${cgroupStillExists}, remainingPids=${remainingPids.join(',')}`);
}
await writeFile(path.join(evidenceRoot, 'cancel-after.json'), JSON.stringify({
  rejected: true,
  error: cancelError.message,
  containerAbsent: true,
  containerNotFound: cancelContainerNotFound,
  scratchRootUnchanged: true,
  cgroupAbsent: true,
  originalCgroupPidsGone: true,
  checkedPids: cgroupProcs,
}, null, 2));

await writeFile(path.join(evidenceRoot, 'RESULT.json'), JSON.stringify({
  status: 'HARNESS_COMPLETED_REVIEW_REQUIRED',
  completedAt: new Date().toISOString(),
  scenarios: ['normal', 'malformed', 'stdout-overflow', 'stderr-overflow', 'external-cancel-process-tree'],
  excludedManualGates: ['timeout', 'oom', 'pids-exhaustion', 'docker-daemon-loss', 'postgres-stale-fence'],
  note: 'A completed harness is not production acceptance. Review raw evidence and execute excluded gates separately.',
}, null, 2));
process.stdout.write(`Acceptance harness completed. Evidence: ${evidenceRoot}\n`);
