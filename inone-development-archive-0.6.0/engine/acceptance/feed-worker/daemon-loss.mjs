import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createFeedWorkerSupervisor } from '../../src/feed-worker-supervisor.js';

const env = (name) => {
  const value = process.env[name];
  if (!value) throw new Error('Missing required environment variable ' + name);
  return value;
};
const dockerPath = env('FEED_ACCEPTANCE_DOCKER');
const image = env('FEED_ACCEPTANCE_IMAGE');
const scratchRoot = env('FEED_ACCEPTANCE_SCRATCH_ROOT');
const evidenceRoot = env('FEED_ACCEPTANCE_EVIDENCE_DIR');
const uid = Number(env('FEED_ACCEPTANCE_UID'));
const gid = Number(env('FEED_ACCEPTANCE_GID'));
if (process.platform !== 'linux' || process.getuid?.() !== 0) {
  throw new Error('Daemon-loss gate must run as root on an isolated Linux runner');
}
if (!path.isAbsolute(dockerPath) || !path.isAbsolute(scratchRoot) || !path.isAbsolute(evidenceRoot)) {
  throw new Error('Daemon-loss gate paths must be absolute');
}
const docker = (args) => execFileSync(dockerPath, args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10_000,
}).trim();
const systemctl = (action, units) => execFileSync('/usr/bin/systemctl', [action, ...units], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15_000,
}).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const id = randomBytes(16).toString('hex');
const name = 'inone-feed-' + id;
const diagnosticsPath = path.join(evidenceRoot, 'failure-diagnostics-' + id + '.json');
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
  timeoutMs: 12_000,
  killGraceMs: 500,
  onFailureDiagnostics: async (context) => {
    await writeFile(diagnosticsPath, JSON.stringify({
      capturedAt: new Date().toISOString(),
      primaryError: context.error,
      containerName: context.containerName,
      cidFile: context.cidFile,
      scratchDir: context.scratchDir,
      dockerCli: context.dockerCli,
      workerStdout: context.workerStdout,
      workerStderr: context.workerStderr,
    }, null, 2));
  },
});
const scratchBefore = (await readdir(scratchRoot)).sort();
const outcome = supervisor.run({
  jobId: id,
  kind: 'image',
  openInput: () => Readable.from([Buffer.from(JSON.stringify({ mode: 'hang' }))]),
}).then(
  (value) => ({ ok: true, value }),
  (error) => ({ ok: false, error }),
);
const waitForContainer = async () => {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const inspected = JSON.parse(docker(['inspect', name]))[0];
      if (inspected.State?.Running && Number.isSafeInteger(inspected.State.Pid) && inspected.State.Pid > 0) {
        return inspected;
      }
    } catch {}
    await sleep(50);
  }
  throw new Error('Daemon-loss gate could not observe the test container running');
};
let daemonStopAttempted = false;
let stopOutput = '';
let stopError = null;
let observed;
let result;
let restoreError = null;
let daemonStartOutput = '';
try {
  observed = await waitForContainer();
  const cgroupLine = (await readFile('/proc/' + observed.State.Pid + '/cgroup', 'utf8'))
    .split(String.fromCharCode(10)).find((line) => line.startsWith('0::'));
  if (!cgroupLine) throw new Error('Test container host PID has no unified cgroup');
  const cgroupPath = cgroupLine.slice(3);
  const cgroupDir = path.join('/sys/fs/cgroup', cgroupPath);
  const workerEvidence = JSON.parse(docker(['exec', name, 'cat', '/work/evidence.json']));
  const pidsDeadline = Date.now() + 5_000;
  let pidsBefore = [];
  while (Date.now() < pidsDeadline) {
    pidsBefore = (await readFile(path.join(cgroupDir, 'cgroup.procs'), 'utf8'))
      .trim().split(/\s+/u).filter(Boolean).map(Number);
    if (pidsBefore.length >= 2) break;
    await sleep(25);
  }
  if (pidsBefore.length < 2) throw new Error('Daemon-loss cgroup snapshot did not include worker and child processes');
  const before = {
    containerId: observed.Id,
    containerName: name,
    state: observed.State,
    hostPid: observed.State.Pid,
    cgroupPath,
    cgroupPids: pidsBefore,
    worker: workerEvidence,
    networkMode: observed.HostConfig?.NetworkMode,
    readonlyRootfs: observed.HostConfig?.ReadonlyRootfs,
    capDrop: observed.HostConfig?.CapDrop,
    securityOpt: observed.HostConfig?.SecurityOpt,
  };
  await writeFile(path.join(evidenceRoot, 'daemon-loss-before.json'), JSON.stringify(before, null, 2));

  daemonStopAttempted = true;
  try {
    stopOutput = systemctl('stop', ['docker.socket', 'docker.service']);
  } catch (error) {
    stopError = error?.stderr?.toString() ?? error?.message ?? String(error);
  }
  result = await outcome;
  if (result.ok) {
    throw new Error('Supervisor unexpectedly returned success while Docker daemon was stopped');
  }
  const failure = result.error;
  const errorMessages = [
    failure?.message ?? String(failure),
    ...(failure?.errors ?? []).map((item) => item?.message ?? String(item)),
  ];
  const cleanupUnconfirmed = failure instanceof AggregateError
    && errorMessages.some((message) => message.includes('Docker container removal could not be confirmed'));
  if (!cleanupUnconfirmed) {
    throw new Error('Daemon outage was not reported as unconfirmed cleanup: ' + errorMessages.join(' | '));
  }
  if (errorMessages.some((message) => message.includes('Docker CLI process group termination could not be confirmed')
    || message.includes('Docker CLI process cleanup could not be confirmed'))) {
    throw new Error('Docker CLI process group cleanup was not confirmed during daemon loss: ' + errorMessages.join(' | '));
  }
  if (stopError) throw new Error('Could not stop Docker daemon/socket: ' + stopError);
  if (stopOutput.includes('Failed')) throw new Error('systemctl reported a Docker stop failure: ' + stopOutput);
} finally {
  if (daemonStopAttempted) {
    try {
      systemctl('start', ['docker.socket']);
      daemonStartOutput = systemctl('start', ['docker.service']);
      let ready = false;
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        try { docker(['info']); ready = true; break; } catch {}
        await sleep(250);
      }
      if (!ready) throw new Error('Docker daemon did not recover after restart');
    } catch (error) {
      restoreError = error?.stderr?.toString() ?? error?.message ?? String(error);
    }
  }
}
if (restoreError) throw new Error('Docker daemon recovery failed: ' + restoreError);
if (!result || result.ok) throw new Error('Daemon-loss supervisor outcome was not captured');
const errorMessages = [
  result.error?.message ?? String(result.error),
  ...(result.error?.errors ?? []).map((item) => item?.message ?? String(item)),
];
let postInspect;
try {
  const current = JSON.parse(docker(['inspect', name]))[0];
  docker(['rm', '-f', name]);
  try {
    docker(['inspect', name]);
    postInspect = { present: true, removed: false };
  } catch (error) {
    const message = error?.stderr?.toString() ?? error?.message ?? String(error);
    if (!/no such (?:object|container)/iu.test(message)) throw error;
    postInspect = { present: false, notFound: message, removedAfterRecovery: true, previousContainerId: current.Id };
  }
} catch (error) {
  const message = error?.stderr?.toString() ?? error?.message ?? String(error);
  if (!/no such (?:object|container)/iu.test(message)) throw error;
  postInspect = { present: false, notFound: message };
}
const diagnostic = JSON.parse(await readFile(diagnosticsPath, 'utf8'));
const before = JSON.parse(await readFile(path.join(evidenceRoot, 'daemon-loss-before.json'), 'utf8'));
let scratchDirectoryAbsent = false;
try { await access(diagnostic.scratchDir); } catch (error) {
  if (error?.code === 'ENOENT') scratchDirectoryAbsent = true;
  else throw error;
}
const cgroupDir = path.join('/sys/fs/cgroup', before.cgroupPath);
const originalPids = before.cgroupPids;
const pidsGoneDeadline = Date.now() + 10_000;
let remainingPids = [];
while (Date.now() < pidsGoneDeadline) {
  remainingPids = [];
  for (const pid of originalPids) {
    try {
      const procCgroup = await readFile('/proc/' + pid + '/cgroup', 'utf8');
      if (procCgroup.includes(before.cgroupPath)) remainingPids.push(pid);
    } catch {}
  }
  if (remainingPids.length === 0) break;
  await sleep(100);
}
const cgroupAbsent = await (async () => {
  try { await stat(cgroupDir); return false; } catch (error) {
    if (error?.code === 'ENOENT') return true;
    throw error;
  }
})();
const scratchAfter = (await readdir(scratchRoot)).sort();
const scratchRootUnchanged = JSON.stringify(scratchBefore) === JSON.stringify(scratchAfter);
const evidence = {
  status: 'PASS',
  daemonStopAttempted,
  dockerStopOutput: stopOutput,
  dockerStartOutput: daemonStartOutput,
  supervisorRejected: true,
  cleanupUnconfirmed: true,
  dockerCliProcessGroupDrained: true,
  supervisorErrors: errorMessages,
  containerAfterRecovery: postInspect,
  cgroupPath: before.cgroupPath,
  cgroupAbsent,
  originalPids,
  remainingPids,
  scratchDirectoryAbsent,
  scratchRootUnchanged,
  readyPublicationAttempted: false,
};
if (!cgroupAbsent || remainingPids.length || !scratchDirectoryAbsent || !scratchRootUnchanged
  || postInspect.present === true || postInspect.removed === false) {
  evidence.status = 'FAIL';
  await writeFile(path.join(evidenceRoot, 'daemon-loss-after.json'), JSON.stringify(evidence, null, 2));
  throw new Error('Daemon-loss recovery cleanup assertions failed: ' + JSON.stringify(evidence));
}
await writeFile(path.join(evidenceRoot, 'daemon-loss-after.json'), JSON.stringify({
  ...evidence,
  scope: 'supervisor-only; application READY publication is covered by the orchestrator regression gate',
}, null, 2));
const summaryPath = path.join(evidenceRoot, 'RESULT.json');
const summary = JSON.parse(await readFile(summaryPath, 'utf8'));
summary.scenarios = [...new Set([...(summary.scenarios ?? []), 'docker-daemon-loss-recovery'])];
summary.excludedManualGates = (summary.excludedManualGates ?? [])
  .filter((gate) => gate !== 'docker-daemon-loss' && gate !== 'cleanup-while-daemon-unavailable');
summary.daemonLossRecoveryStatus = 'PASS';
summary.cleanupWhileDaemonUnavailableStatus = 'PASS';
summary.note = 'All configured isolated acceptance scenarios completed. Review the raw evidence; this is not production acceptance.';
await writeFile(summaryPath, JSON.stringify(summary, null, 2));
try {
  const journal = execFileSync('/usr/bin/journalctl', ['-u', 'docker.service', '-n', '200', '--no-pager'], {
    encoding: 'utf8', timeout: 10_000,
  });
  await writeFile(path.join(evidenceRoot, 'docker-daemon-journal.txt'), journal);
} catch (error) {
  await writeFile(path.join(evidenceRoot, 'docker-daemon-journal-error.txt'), error?.message ?? String(error));
}
process.stdout.write('Docker daemon-loss/recovery gate completed; evidence: ' + evidenceRoot + '\n');
