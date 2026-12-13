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

const stage = (message) => process.stdout.write(`[feed-acceptance] ${new Date().toISOString()} ${message}\\n`);
const docker = (args, options = {}) => execFileSync(dockerPath, args, {
  encoding: 'utf8',
  timeout: 10_000,
  maxBuffer: 4 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'pipe'],
  ...options,
}).trim();
const controllersPath = '/sys/fs/cgroup/cgroup.controllers';
const controllers = (await readFile(controllersPath, 'utf8')).trim().split(/\s+/u);
for (const controller of ['cpu', 'memory', 'pids']) {
  if (!controllers.includes(controller)) throw new Error(`Host cgroup v2 controller ${controller} is unavailable`);
}
const info = JSON.parse(docker(['info', '--format', '{{json .}}']));
stage('host Docker/cgroup preflight passed');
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
  dockerCgroupDriver: info.CgroupDriver,
  controllers,
  image,
  imageId: docker(['image', 'inspect', image, '--format', '{{.Id}}']),
  uid, gid, scratchRoot,
};
await writeFile(path.join(evidenceRoot, 'host.json'), JSON.stringify(metadata, null, 2));
stage('host evidence recorded; starting normal worker scenario');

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

const captureHostCgroup = async (inspectResult) => {
  if (!inspectResult.ok) return { available: false, reason: 'docker-inspect-failed' };
  try {
    const container = JSON.parse(inspectResult.stdout)[0];
    let cgroupDir = null;
    if (Number.isSafeInteger(container.State?.Pid) && container.State.Pid > 0) {
      const procCgroup = await readFile('/proc/' + container.State.Pid + '/cgroup', 'utf8');
      const unified = procCgroup.split(String.fromCharCode(10)).find((line) => line.startsWith('0::'));
      if (unified) cgroupDir = path.join('/sys/fs/cgroup', unified.slice(3));
    }
    if (!cgroupDir && container.Id && info.CgroupDriver === 'systemd') {
      cgroupDir = path.join('/sys/fs/cgroup/system.slice', 'docker-' + container.Id + '.scope');
    } else if (!cgroupDir && container.Id && info.CgroupDriver === 'cgroupfs') {
      cgroupDir = path.join('/sys/fs/cgroup/docker', container.Id);
    }
    if (!cgroupDir) return { available: false, reason: 'cgroup-path-unresolved', containerState: container.State };
    try {
      const directory = await stat(cgroupDir);
      if (!directory.isDirectory()) return { available: false, path: cgroupDir, reason: 'not-a-directory' };
    } catch (error) {
      return { available: false, path: cgroupDir, reason: error.code ?? error.message };
    }
    const files = {};
    for (const name of ['memory.events', 'pids.events', 'memory.current', 'memory.max', 'cpu.max', 'pids.current', 'pids.max', 'cgroup.procs']) {
      try { files[name] = await readFile(path.join(cgroupDir, name), 'utf8'); }
      catch (error) { files[name] = 'unavailable:' + (error.code ?? error.message); }
    }
    return { available: true, path: cgroupDir, files };
  } catch (error) {
    return { available: false, reason: error.message };
  }
};

const supervisorOptions = {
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
  onBeforeArtifactCopy: async (context) => {
    stage(`collecting pre-copy diagnostics for ${context.jobId}`);
    const inspect = captureDockerDiagnostic(['inspect', context.containerId]);
    const diagnostics = {
      capturedAt: new Date().toISOString(),
      stage: 'immediately-before-artifact-copy',
      jobId: context.jobId,
      containerId: context.containerId,
      containerName: context.containerName,
      manifest: context.manifest,
      artifactNames: context.artifactNames,
      workerStdout: context.workerStdout,
      workerStderr: context.workerStderr,
      hostCgroup: await captureHostCgroup(inspect),
      commands: {
        inspect,
        logs: captureDockerDiagnostic(['logs', context.containerId]),
        workListing: captureDockerDiagnostic(['exec', context.containerId, 'ls', '-la', '/work']),
        workerIdentity: captureDockerDiagnostic(['exec', context.containerId, 'id']),
        evidenceStat: captureDockerDiagnostic(['exec', context.containerId, 'stat', '/work/evidence.json']),
        workerEvidence: captureDockerDiagnostic(['exec', context.containerId, 'cat', '/work/evidence.json']),
        resultStat: captureDockerDiagnostic(['exec', context.containerId, 'stat', '/work/result.bin']),
        memoryEvents: captureDockerDiagnostic(['exec', context.containerId, 'cat', '/sys/fs/cgroup/memory.events']),
        pidsEvents: captureDockerDiagnostic(['exec', context.containerId, 'cat', '/sys/fs/cgroup/pids.events']),
        memoryCurrent: captureDockerDiagnostic(['exec', context.containerId, 'cat', '/sys/fs/cgroup/memory.current']),
        pidsCurrent: captureDockerDiagnostic(['exec', context.containerId, 'cat', '/sys/fs/cgroup/pids.current']),
      },
    };
    await writeFile(
      path.join(evidenceRoot, 'before-artifact-copy-' + context.jobId + '.json'),
      JSON.stringify(diagnostics, null, 2),
    );
    stage(`pre-copy diagnostics recorded for ${context.jobId}`);
  },
  onFailureDiagnostics: async (context) => {
    const target = context.containerId || context.containerName;
    const inspect = captureDockerDiagnostic(['inspect', target]);
    const diagnostics = {
      capturedAt: new Date().toISOString(),
      jobId: context.jobId,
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
      hostCgroup: await captureHostCgroup(inspect),
      commands: {
        inspect,
        logs: captureDockerDiagnostic(['logs', target]),
        workListing: captureDockerDiagnostic(['exec', target, 'ls', '-la', '/work']),
        workerIdentity: captureDockerDiagnostic(['exec', '--user', uid + ':' + gid, target, 'id']),
        evidenceStat: captureDockerDiagnostic(['exec', target, 'stat', '/work/evidence.json']),
        resultStat: captureDockerDiagnostic(['exec', target, 'stat', '/work/result.bin']),
        memoryEvents: captureDockerDiagnostic(['exec', target, 'cat', '/sys/fs/cgroup/memory.events']),
        pidsEvents: captureDockerDiagnostic(['exec', target, 'cat', '/sys/fs/cgroup/pids.events']),
        memoryCurrent: captureDockerDiagnostic(['exec', target, 'cat', '/sys/fs/cgroup/memory.current']),
        pidsCurrent: captureDockerDiagnostic(['exec', target, 'cat', '/sys/fs/cgroup/pids.current']),
      },
    };
    await writeFile(
      path.join(evidenceRoot, 'failure-diagnostics-' + context.jobId + '.json'),
      JSON.stringify(diagnostics, null, 2),
    );
  },
};
const supervisor = createFeedWorkerSupervisor(supervisorOptions);
const timeoutSupervisor = createFeedWorkerSupervisor({ ...supervisorOptions, timeoutMs: 8_000 });
const assertPreCopyDiagnostics = async (id, expectedMode) => {
  const file = path.join(evidenceRoot, 'before-artifact-copy-' + id + '.json');
  const diagnostic = JSON.parse(await readFile(file, 'utf8'));
  const commands = diagnostic.commands ?? {};
  const requiredCommands = [
    'inspect', 'logs', 'workListing', 'workerIdentity', 'evidenceStat',
    'workerEvidence', 'resultStat', 'memoryEvents', 'pidsEvents',
    'memoryCurrent', 'pidsCurrent',
  ];
  for (const name of requiredCommands) {
    if (commands[name]?.ok !== true) {
      throw new Error('Pre-copy diagnostic command failed: ' + name + ' for ' + id);
    }
  }
  const inspected = JSON.parse(commands.inspect.stdout)[0];
  const workerEvidence = JSON.parse(commands.workerEvidence.stdout);
  const hostFiles = diagnostic.hostCgroup?.files ?? {};
  const listing = commands.workListing.stdout;
  const workerIdentity = commands.workerIdentity.stdout;
  const evidenceSize = Number(commands.evidenceStat.stdout.match(/Size:\s+(\d+)/u)?.[1] ?? 0);
  const resultSize = Number(commands.resultStat.stdout.match(/Size:\s+(\d+)/u)?.[1] ?? 0);
  const ulimit = inspected.HostConfig?.Ulimits?.find((item) => item.Name === 'nofile');
  const checks = {
    stage: diagnostic.stage === 'immediately-before-artifact-copy',
    containerRunning: inspected.State?.Running === true,
    networkNone: inspected.HostConfig?.NetworkMode === 'none',
    readonlyRootfs: inspected.HostConfig?.ReadonlyRootfs === true,
    capDropAll: inspected.HostConfig?.CapDrop?.includes('ALL') === true,
    noNewPrivileges: inspected.HostConfig?.SecurityOpt?.some((item) => /no-new-privileges(?::|=)true/u.test(item)) === true,
    workerIdentity: workerIdentity.includes('uid=65532 gid=65532'),
    workerMode: workerEvidence.mode === expectedMode,
    workFiles: listing.includes('evidence.json') && listing.includes('result.bin'),
    evidenceFileSize: evidenceSize > 0,
    resultFileSize: resultSize > 0,
    memoryMax: hostFiles['memory.max']?.trim() === '134217728',
    cpuMax: hostFiles['cpu.max']?.trim() === '100000 100000',
    pidsMax: hostFiles['pids.max']?.trim() === '64',
    memoryLimit: inspected.HostConfig?.Memory === 134217728,
    cpuLimit: inspected.HostConfig?.NanoCpus === 1000000000,
    pidLimit: inspected.HostConfig?.PidsLimit === 64,
    fdLimit: ulimit?.Soft === 128 && ulimit?.Hard === 128,
    tmpfs: Boolean(inspected.HostConfig?.Tmpfs?.['/tmp'] && inspected.HostConfig?.Tmpfs?.['/work']),
  };
  const failed = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  if (failed.length) {
    throw new Error('Pre-copy diagnostics failed checks for ' + id + ': ' + failed.join(', '));
  }
  return { file: path.basename(file), checks, evidenceSize, resultSize, workerEvidence };
};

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
const waitForCgroupProcesses = async (cgroupDir, minimum, label) => {
  const deadline = Date.now() + 5_000;
  let pids = [];
  while (Date.now() < deadline) {
    pids = (await readFile(path.join(cgroupDir, 'cgroup.procs'), 'utf8'))
      .trim().split(/\s+/u).filter(Boolean).map(Number);
    if (pids.length >= minimum) return pids;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(label + ' cgroup process snapshot did not include worker and child: ' + pids.join(','));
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
const assertScratchRootEmpty = async (label) => {
  const remaining = await snapshotRoot();
  if (remaining.length !== 0) {
    throw new Error('Scratch root is not empty after ' + label + ': ' + remaining.join(','));
  }
};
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
  let successfulResult;
  try {
    successfulResult = await supervisor.run({ jobId: id, kind: 'image', openInput: () => inputFor(mode) });
  } catch (error) { rejection = error; }
  if (successfulResult) await successfulResult.cleanup();
  if (!rejection) throw new Error('Expected mode ' + mode + ' to reject');
  if (rejection instanceof AggregateError) {
    throw new Error('Failure mode ' + mode + ' had unconfirmed secondary cleanup: '
      + rejection.errors.map((item) => item.message).join(' | '));
  }
  const containerNotFound = await assertAbsent(name);
  const after = await snapshotRoot();
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error(`Scratch root changed after failed mode ${mode}: ${JSON.stringify({ before, after })}`);
  }
  await writeFile(path.join(evidenceRoot, evidenceName + '.json'), JSON.stringify({
    mode, jobId: id, rejected: true, error: rejection.message,
    aggregateErrors: rejection.errors?.map((item) => item.message) ?? [],
    diagnosticsFile: 'failure-diagnostics-' + id + '.json',
    containerAbsent: true, containerNotFound, scratchRootUnchanged: true,
  }, null, 2));
  return { id, rejection };
};

const normalId = jobId();
const normal = await supervisor.run({
  jobId: normalId, kind: 'image', openInput: () => inputFor('normal'),
});
stage(`normal worker completed in ${normal.elapsedMs}ms`);
let normalError = null;
let normalDiagnostics;
try {
  const evidence = JSON.parse(await readFile(path.join(normal.scratchDir, 'evidence.json'), 'utf8'));
  const artifact = await readFile(path.join(normal.scratchDir, 'result.bin'));
  normalDiagnostics = await assertPreCopyDiagnostics(normalId, 'normal');
  if (normal.dockerCliProcessGroupDrained !== true
    || !evidence.memoryMax || !evidence.cpuMax || !evidence.pidsMax
    || artifact.toString() !== 'inone-feed-acceptance-only') {
    throw new Error('Normal worker did not return expected resource evidence and artifact');
  }
  await writeFile(path.join(evidenceRoot, 'normal.json'), JSON.stringify({
    manifest: normal.manifest,
    cgroup: evidence,
    artifactBytes: artifact.length,
    elapsedMs: normal.elapsedMs,
    dockerCliProcessGroupDrained: normal.dockerCliProcessGroupDrained,
    preCopyDiagnostics: normalDiagnostics,
  }, null, 2));
} catch (error) {
  normalError = error;
}
let normalCleanupError = null;
try {
  await normal.cleanup();
  await assertScratchRootEmpty('normal successful cleanup');
} catch (error) {
  normalCleanupError = error;
}
if (normalError && normalCleanupError) {
  throw new AggregateError([normalError, normalCleanupError], 'Normal scenario and scratch cleanup both failed');
}
if (normalError) throw normalError;
if (normalCleanupError) throw normalCleanupError;

for (const mode of ['malformed', 'stdout-overflow', 'stderr-overflow']) {
  stage(`starting rejection scenario: ${mode}`);
  await assertRejectedAndClean(mode);
  stage(`rejection scenario passed: ${mode}`);
}
const runResourceScenario = async (mode, evidenceName, validate) => {
  const id = jobId();
  const result = await supervisor.run({ jobId: id, kind: 'image', openInput: () => inputFor(mode) });
  let primaryError = null;
  try {
    const evidence = JSON.parse(await readFile(path.join(result.scratchDir, 'evidence.json'), 'utf8'));
    const artifact = await readFile(path.join(result.scratchDir, 'result.bin'));
    const preCopyDiagnostics = await assertPreCopyDiagnostics(id, mode);
    if (result.dockerCliProcessGroupDrained !== true) {
      throw new Error(mode + ' scenario did not confirm Docker CLI process-group drain');
    }
    if (artifact.toString() !== 'inone-feed-acceptance-only') {
      throw new Error(mode + ' scenario did not return its expected artifact');
    }
    const checks = validate(evidence);
    await writeFile(path.join(evidenceRoot, evidenceName + '.json'), JSON.stringify({
      mode, jobId: id, evidence, artifactBytes: artifact.length, checks,
      preCopyDiagnostics,
      dockerCliProcessGroupDrained: result.dockerCliProcessGroupDrained,
      containerCompleted: true, artifactCopiedBeforeContainerExit: true,
    }, null, 2));
  } catch (error) {
    primaryError = error;
  }
  let cleanupError = null;
  try {
    await result.cleanup();
    await assertScratchRootEmpty(mode + ' successful cleanup');
  } catch (error) {
    cleanupError = error;
  }
  if (primaryError && cleanupError) {
    throw new AggregateError([primaryError, cleanupError], mode + ' scenario and scratch cleanup both failed');
  }
  if (primaryError) throw primaryError;
  if (cleanupError) throw cleanupError;
};
stage('starting OOM resource scenario');
await runResourceScenario('oom', 'oom', (evidence) => {
  const oomKillCount = Number(evidence.memoryEvents.split(String.fromCharCode(10))
    .map((line) => line.trim().split(' ').filter(Boolean))
    .find((parts) => parts[0] === 'oom_kill')?.[1] ?? 0);
  if (evidence.childSignal !== 'SIGKILL' || oomKillCount < 1
    || evidence.memoryMax !== '134217728') {
    throw new Error('OOM scenario did not prove child SIGKILL and cgroup memory.events oom_kill');
  }
  return { childSignal: evidence.childSignal, oomKillCount, memoryMax: evidence.memoryMax };
});
stage('OOM resource scenario passed; starting PID limit scenario');
await runResourceScenario('pids', 'pids', (evidence) => {
  const pidsMaxEvent = Number(evidence.pidsEvents.split(String.fromCharCode(10))
    .map((line) => line.trim().split(' ').filter(Boolean))
    .find((parts) => parts[0] === 'max')?.[1] ?? 0);
  if (!(evidence.startedChildren > 0 && evidence.startedChildren < 256)
    || evidence.pidsMax !== '64' || pidsMaxEvent < 1
    || !(Number(evidence.pidsCurrentAtLimit) > 1 && Number(evidence.pidsCurrentAtLimit) <= 64)
    || evidence.remainingChildren !== 0) {
    throw new Error('PID exhaustion scenario did not prove pids.max enforcement, pids.events and child cleanup');
  }
  return {
    startedChildren: evidence.startedChildren,
    shellExitCode: evidence.shellExitCode,
    shellSignal: evidence.shellSignal,
    pidsMax: evidence.pidsMax,
    pidsMaxEvent,
    remainingChildren: evidence.remainingChildren,
  };
});

stage('PID limit scenario passed; starting hard-timeout process-tree scenario');
// Exercise cancellation with a worker and a child process that deliberately ignore TERM.
const timeoutId = jobId();
const timeoutName = nameFor(timeoutId);
const timeoutScratchBefore = await snapshotRoot();
const timeoutPromise = timeoutSupervisor.run({
  jobId: timeoutId,
  kind: 'image',
  openInput: () => inputFor('hang'),
}).then(
  (value) => ({ ok: true, value }),
  (error) => ({ ok: false, error }),
);
const timeoutRunning = await waitForContainer(timeoutName);
stage('hard-timeout worker is running; collecting cgroup evidence');
const timeoutHostPid = timeoutRunning.State.Pid;
const timeoutCgroupEntry = (await readFile('/proc/' + timeoutHostPid + '/cgroup', 'utf8'))
  .split(String.fromCharCode(10)).find((line) => line.startsWith('0::'));
if (!timeoutCgroupEntry) throw new Error('Timeout worker host PID has no unified cgroup');
const timeoutCgroupPath = timeoutCgroupEntry.slice(3);
const timeoutCgroupDir = path.join('/sys/fs/cgroup', timeoutCgroupPath);
const timeoutWorkerEvidence = JSON.parse(docker(['exec', timeoutName, 'cat', '/work/evidence.json']));
const timeoutCgroupProcs = await waitForCgroupProcesses(timeoutCgroupDir, 2, 'Hard-timeout');
await writeFile(path.join(evidenceRoot, 'timeout-before.json'), JSON.stringify({
  inspect: timeoutRunning,
  hostPid: timeoutHostPid,
  cgroupPath: timeoutCgroupPath,
  cgroupProcs: timeoutCgroupProcs,
  worker: timeoutWorkerEvidence,
}, null, 2));
const timeoutOutcome = await timeoutPromise;
const timeoutError = timeoutOutcome.ok ? null : timeoutOutcome.error;
if (!timeoutError) throw new Error('Hard-timeout scenario unexpectedly resolved successfully');
const timeoutMessages = [timeoutError.message, ...(timeoutError.errors ?? []).map((item) => item.message)];
if (!timeoutMessages.some((message) => message.includes('hard deadline exceeded'))) {
  throw new Error('Hard-timeout scenario rejected for the wrong reason: ' + timeoutMessages.join('; '));
}
if (timeoutError instanceof AggregateError) {
  throw new Error('Hard timeout had unconfirmed secondary cleanup: '
    + timeoutMessages.join(' | '));
}
const timeoutContainerNotFound = await assertAbsent(timeoutName);
const timeoutScratchAfter = await snapshotRoot();
if (JSON.stringify(timeoutScratchBefore) !== JSON.stringify(timeoutScratchAfter)) {
  throw new Error('Scratch root changed after hard timeout');
}
const timeoutCgroupDeadline = Date.now() + 10_000;
while (Date.now() < timeoutCgroupDeadline) {
  try { await stat(timeoutCgroupDir); await new Promise((resolve) => setTimeout(resolve, 100)); }
  catch (error) { if (error?.code === 'ENOENT') break; throw error; }
}
let timeoutCgroupStillExists = true;
try { await stat(timeoutCgroupDir); }
catch (error) { if (error?.code === 'ENOENT') timeoutCgroupStillExists = false; else throw error; }
const timeoutRemainingPids = [];
for (const pid of timeoutCgroupProcs) {
  try { await stat('/proc/' + pid); timeoutRemainingPids.push(pid); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
}
if (timeoutCgroupStillExists || timeoutRemainingPids.length) {
  throw new Error('Hard-timeout cleanup incomplete: cgroupStillExists=' + timeoutCgroupStillExists
    + ', remainingPids=' + timeoutRemainingPids.join(','));
}
await writeFile(path.join(evidenceRoot, 'timeout-after.json'), JSON.stringify({
  rejected: true,
  error: timeoutError.message,
  containerAbsent: true,
  containerNotFound: timeoutContainerNotFound,
  scratchRootUnchanged: true,
  cgroupAbsent: true,
  originalCgroupPidsGone: true,
  checkedPids: timeoutCgroupProcs,
}, null, 2));

const cancelId = jobId();
const cancelName = nameFor(cancelId);
const cancelScratchBefore = await snapshotRoot();
stage('hard-timeout process-tree cleanup passed; starting external cancellation scenario');
const cancelController = new AbortController();
const cancelPromise = supervisor.run({
  jobId: cancelId,
  kind: 'image',
  openInput: () => inputFor('hang'),
  signal: cancelController.signal,
}).then(
  (value) => ({ ok: true, value }),
  (error) => ({ ok: false, error }),
);
const running = await waitForContainer(cancelName);
stage('external-cancellation worker is running; collecting cgroup evidence');
const hostPid = running.State.Pid;
if (!Number.isSafeInteger(hostPid) || hostPid <= 0) throw new Error('Docker did not expose a valid container host PID');
const cgroupEntry = (await readFile(`/proc/${hostPid}/cgroup`, 'utf8')).split('\n').find((line) => line.startsWith('0::'));
if (!cgroupEntry) throw new Error('Container host PID is not attached to a unified cgroup');
const cgroupPath = cgroupEntry.slice(3);
const cgroupDir = path.join('/sys/fs/cgroup', cgroupPath);
const inspectBefore = running;
const workerEvidencePath = path.join(evidenceRoot, 'cancel-worker.json');
const workerEvidence = JSON.parse(docker(['exec', cancelName, 'cat', '/work/evidence.json']));
const cgroupProcs = await waitForCgroupProcesses(cgroupDir, 2, 'External-cancel');
await writeFile(workerEvidencePath, JSON.stringify(workerEvidence, null, 2));
await writeFile(path.join(evidenceRoot, 'cancel-before.json'), JSON.stringify({
  inspect: inspectBefore,
  hostPid,
  cgroupPath,
  cgroupProcs,
  worker: workerEvidence,
}, null, 2));
cancelController.abort(new Error('acceptance external cancellation'));
const cancelOutcome = await cancelPromise;
const cancelError = cancelOutcome.ok ? null : cancelOutcome.error;
if (!cancelError) throw new Error('Cancellation scenario unexpectedly resolved successfully');
if (cancelError instanceof AggregateError) {
  throw new Error('External cancellation had unconfirmed secondary cleanup: '
    + [cancelError.message, ...(cancelError.errors ?? []).map((item) => item.message)].join(' | '));
}
const cancelContainerNotFound = await assertAbsent(cancelName);
const cancelScratchAfter = await snapshotRoot();
if (JSON.stringify(cancelScratchBefore) !== JSON.stringify(cancelScratchAfter)) {
  throw new Error('Scratch root changed after external cancellation');
}
const cgroupGoneDeadline = Date.now() + 10_000;
while (Date.now() < cgroupGoneDeadline) {
  try { await stat(cgroupDir); await new Promise((resolve) => setTimeout(resolve, 100)); }
  catch (error) { if (error?.code === 'ENOENT') break; throw error; }
}
let cgroupStillExists = true;
try { await stat(cgroupDir); }
catch (error) { if (error?.code === 'ENOENT') cgroupStillExists = false; else throw error; }
const remainingPids = [];
for (const pid of cgroupProcs) {
  try { await stat(`/proc/${pid}`); remainingPids.push(pid); }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }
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

stage('all worker isolation scenarios passed; writing final evidence');
await writeFile(path.join(evidenceRoot, 'RESULT.json'), JSON.stringify({
  status: 'HARNESS_COMPLETED_REVIEW_REQUIRED',
  completedAt: new Date().toISOString(),
  scenarios: [
    'normal', 'malformed', 'stdout-overflow', 'stderr-overflow',
    'hard-timeout', 'oom', 'pids-exhaustion', 'external-cancel-process-tree',
  ],
  excludedManualGates: ['docker-daemon-loss', 'cleanup-while-daemon-unavailable'],
  note: 'A completed harness is not production acceptance. Review raw evidence and execute excluded gates separately.',
}, null, 2));
process.stdout.write(`Acceptance harness completed. Evidence: ${evidenceRoot}\n`);
