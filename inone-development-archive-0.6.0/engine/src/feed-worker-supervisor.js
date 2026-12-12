import { spawn as nodeSpawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { chmod, lstat, mkdtemp, readFile, readdir, rm, statfs } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const IMAGE_DIGEST = /^.+@sha256:[a-f0-9]{64}$/u;
const TMPFS_MAGIC = 0x01021994;
const JOB_ID = /^[a-f0-9]{32}$/u;
const CGROUP_CONTROLLERS = '/sys/fs/cgroup/cgroup.controllers';
const MAX_PROTOCOL_BYTES = 64 * 1024;
const MAX_STDERR_BYTES = 16 * 1024;
const WORKER_FILE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/u;
const closedDockerCliProcesses = new WeakSet();

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`Feed worker ${label} must be a positive safe integer`);
  }
  return value;
}

function validateConfig(config) {
  if (!config || typeof config !== 'object') throw new TypeError('Feed worker configuration is required');
  if (typeof config.image !== 'string' || !IMAGE_DIGEST.test(config.image)) {
    throw new TypeError('Feed worker image must be pinned by sha256 digest');
  }
  if (typeof config.scratchRoot !== 'string' || !path.isAbsolute(config.scratchRoot)
    || config.scratchRoot.includes(',')) {
    throw new TypeError('Feed worker scratchRoot must be an absolute path');
  }
  const uid = positiveInteger(config.uid, 'uid');
  const gid = positiveInteger(config.gid, 'gid');
  const memoryBytes = positiveInteger(config.memoryBytes, 'memoryBytes');
  const pidsLimit = positiveInteger(config.pidsLimit, 'pidsLimit');
  const nofile = positiveInteger(config.nofile, 'nofile');
  const scratchBytes = positiveInteger(config.scratchBytes, 'scratchBytes');
  if (typeof config.cpus !== 'number' || !Number.isFinite(config.cpus)
    || config.cpus <= 0 || config.cpus > 64) {
    throw new TypeError('Feed worker cpus must be a finite value in (0, 64]');
  }
  if (!Number.isSafeInteger(config.timeoutMs) || config.timeoutMs < 100
    || config.timeoutMs > 30 * 60 * 1000) {
    throw new TypeError('Feed worker timeoutMs is outside the supported range');
  }
  if (!Number.isSafeInteger(config.killGraceMs) || config.killGraceMs < 100
    || config.killGraceMs > 10_000) {
    throw new TypeError('Feed worker killGraceMs is outside the supported range');
  }
  return { ...config, uid, gid, memoryBytes, pidsLimit, nofile, scratchBytes };
}

function assertAbortSignal(signal) {
  if (signal !== undefined && (!signal || typeof signal.addEventListener !== 'function')) {
    throw new TypeError('Feed worker signal must be an AbortSignal');
  }
}

function boundedAppend(current, chunk, limit, label) {
  const next = current + chunk.toString('utf8');
  if (Buffer.byteLength(next, 'utf8') > limit) {
    throw new Error(`Feed worker ${label} exceeded its byte limit`);
  }
  return next;
}

function spawnAndCollect(spawn, executable, args, options, limits = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { shell: false, windowsHide: true, ...options });
    let stdout = '';
    let stderr = '';
    let settled = false;
    child.stdout?.on('data', (chunk) => {
      try { stdout = boundedAppend(stdout, chunk, limits.stdout ?? MAX_PROTOCOL_BYTES, 'stdout'); }
      catch (error) { child.kill('SIGKILL'); finish(error); }
    });
    child.stderr?.on('data', (chunk) => {
      try { stderr = boundedAppend(stderr, chunk, limits.stderr ?? MAX_STDERR_BYTES, 'stderr'); }
      catch (error) { child.kill('SIGKILL'); finish(error); }
    });
    child.once('error', finish);
    child.once('close', (code, signal) => {
      closedDockerCliProcesses.add(child);
      if (code !== 0) {
        finish(new Error(`Feed worker Docker command failed (code=${code}, signal=${signal ?? 'none'}): ${stderr.slice(0, 1000)}`));
      } else finish(null, { stdout, stderr });
    });
    function finish(error, value) {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(value);
    }
  });
}

async function dockerControl(spawn, dockerPath, args, { signal, timeoutMs = 10_000, killGraceMs = 500 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(dockerPath, args, {
      shell: false,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C' },
    });
    let stderr = '';
    let settled = false;
    let deadline;
    let killTimer;
    let confirmationTimer;
    let terminationReason = null;

    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      clearTimeout(killTimer);
      clearTimeout(confirmationTimer);
      signal?.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve();
    };
    const killGroup = (name) => {
      try { process.kill(-child.pid, name); }
      catch {
        try { child.kill(name); }
        catch {}
      }
    };
    const terminate = (reason) => {
      if (terminationReason) return;
      terminationReason = reason instanceof Error ? reason : new Error('Feed worker Docker control was terminated');
      killGroup('SIGTERM');
      killTimer = setTimeout(() => {
        killGroup('SIGKILL');
        confirmationTimer = setTimeout(() => {
          finish(new AggregateError(
            [terminationReason],
            'Docker CLI process termination could not be confirmed after SIGKILL',
          ));
        }, killGraceMs);
        confirmationTimer.unref?.();
      }, killGraceMs);
      killTimer.unref?.();
    };
    const onAbort = () => terminate(signal.reason instanceof Error
      ? signal.reason : new Error('Feed worker Docker control was aborted'));

    child.stderr?.on('data', (chunk) => {
      try { stderr = boundedAppend(stderr, chunk, 4096, 'Docker control diagnostics'); }
      catch (error) { terminate(error); }
    });
    child.once('error', (error) => {
      if (child.pid && child.exitCode === null && child.signalCode === null) terminate(error);
      else finish(error);
    });
    child.once('close', (code, exitSignal) => {
      closedDockerCliProcesses.add(child);
      const commandError = terminationReason ?? (code !== 0
        ? new Error(`Feed worker Docker control failed (code=${code}, signal=${exitSignal ?? 'none'}): ${stderr.slice(0, 1000)}`)
        : null);
      stopDockerCliProcessGroup(child, killGraceMs).then((stopped) => {
        if (!stopped) {
          const groupError = new Error('Docker control process group termination could not be confirmed');
          finish(new AggregateError(
            commandError ? [commandError, groupError] : [groupError],
            'Feed worker Docker control process cleanup could not be confirmed',
          ));
        } else finish(commandError);
      }, (error) => {
        finish(new AggregateError(
          commandError ? [commandError, error] : [error],
          'Feed worker Docker control process cleanup failed',
        ));
      });
    });

    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
    else {
      deadline = setTimeout(() => terminate(new Error('Feed worker Docker control deadline exceeded')), timeoutMs);
      deadline.unref?.();
    }
  });
}

async function dockerCliProcessGroupSnapshot(groupId) {
  if (!Number.isSafeInteger(groupId) || groupId <= 0) return [];
  let entries;
  try { entries = await readdir('/proc'); } catch { return null; }
  const members = [];
  for (const entry of entries) {
    if (!Number.isInteger(Number(entry))) continue;
    try {
      const raw = await readFile(`/proc/${entry}/stat`, 'utf8');
      const closeParen = raw.lastIndexOf(')');
      if (closeParen < 0) continue;
      const fields = raw.slice(closeParen + 2).trim().split(' ').filter(Boolean);
      if (Number(fields[2]) !== groupId) continue;
      let command = '';
      try { command = (await readFile(`/proc/${entry}/cmdline`)).toString('utf8').split(String.fromCharCode(0)).join(' ').trim(); } catch {}
      members.push({ pid: Number(entry), state: fields[0], ppid: Number(fields[1]), pgid: Number(fields[2]), command });
    } catch {}
  }
  return members;
}

async function copyDockerArtifact(spawn, dockerPath, containerId, fileName, destination, {
  signal, timeoutMs, killGraceMs, maxBytes,
}) {
  const child = spawn(dockerPath, ['exec', containerId, 'cat', `/work/${fileName}`], {
    shell: false,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C' },
  });
  let bytes = 0;
  let stderr = '';
  let terminationReason = null;
  let deadline;
  let killTimer;
  const terminate = (reason) => {
    if (terminationReason) return;
    terminationReason = reason instanceof Error ? reason : new Error('Feed worker artifact transfer was terminated');
    try { process.kill(-child.pid, 'SIGTERM'); }
    catch { try { child.kill('SIGTERM'); } catch {} }
    killTimer = setTimeout(() => {
      try { process.kill(-child.pid, 'SIGKILL'); }
      catch { try { child.kill('SIGKILL'); } catch {} }
    }, killGraceMs);
    killTimer.unref?.();
  };
  const onAbort = () => terminate(signal.reason instanceof Error
    ? signal.reason : new Error('Feed worker artifact transfer was aborted'));
  const closePromise = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, exitSignal) => {
      closedDockerCliProcesses.add(child);
      if (code === 0) resolve();
      else reject(new Error(
        `Feed worker artifact transfer failed (code=${code}, signal=${exitSignal ?? 'none'}): ${stderr.slice(0, 1000)}`,
      ));
    });
  });
  child.stderr.on('data', (chunk) => {
    try { stderr = boundedAppend(stderr, chunk, 4096, 'artifact transfer diagnostics'); }
    catch (error) { terminate(error); }
  });
  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      bytes += chunk.length;
      if (bytes > maxBytes) callback(new Error(`Feed worker artifact ${fileName} exceeded the transfer byte limit`));
      else callback(null, chunk);
    },
  });
  const transferPromise = pipeline(
    child.stdout,
    limiter,
    createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
  );
  signal?.addEventListener('abort', onAbort, { once: true });
  if (signal?.aborted) onAbort();
  else {
    deadline = setTimeout(() => terminate(new Error('Feed worker artifact transfer deadline exceeded')), timeoutMs);
    deadline.unref?.();
  }
  try {
    await Promise.all([transferPromise, closePromise]);
    if (terminationReason) throw terminationReason;
    if (!await stopDockerCliProcessGroup(child, killGraceMs)) {
      const members = await dockerCliProcessGroupSnapshot(child.pid);
      throw new Error(
        `Docker CLI artifact-transfer process group termination could not be confirmed `
        + `(pid=${child.pid}, exitCode=${child.exitCode}, signalCode=${child.signalCode}, `
        + `closed=${closedDockerCliProcesses.has(child)}, bytes=${bytes}, members=${JSON.stringify(members)})`,
      );
    }
    return bytes;
  } catch (error) {
    terminate(terminationReason ?? error);
    const stopped = await stopDockerCliProcessGroup(child, killGraceMs);
    if (stopped) await Promise.allSettled([transferPromise, closePromise]);
    await rm(destination, { force: true });
    if (!stopped) {
      const members = await dockerCliProcessGroupSnapshot(child.pid);
      throw new AggregateError(
        [
          terminationReason ?? error,
          new Error(
            `Docker CLI process group remained after cleanup `
            + `(pid=${child.pid}, exitCode=${child.exitCode}, signalCode=${child.signalCode}, `
            + `closed=${closedDockerCliProcesses.has(child)}, bytes=${bytes}, members=${JSON.stringify(members)})`,
          ),
        ],
        'Feed worker artifact transfer failed and Docker CLI process cleanup could not be confirmed',
      );
    }
    throw terminationReason ?? error;
  } finally {
    clearTimeout(deadline);
    clearTimeout(killTimer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function stopDockerCliProcessGroup(child, graceMs) {
  if (!child) return true;
  const pid = child.pid;
  if (!Number.isSafeInteger(pid) || pid <= 0) return true;

  const processGroupMembers = async () => {
    let entries;
    try { entries = await readdir('/proc'); }
    catch { return null; }
    const members = [];
    for (const entry of entries) {
      if (!/^\\d+$/u.test(entry)) continue;
      let stat;
      try { stat = await readFile(`/proc/${entry}/stat`, 'utf8'); }
      catch (error) {
        if (error?.code === 'ENOENT') continue;
        return null;
      }
      const closeParen = stat.lastIndexOf(')');
      if (closeParen < 0) return null;
      const fields = stat.slice(closeParen + 2).trim().split(/\\s+/u);
      const state = fields[0];
      const processGroup = Number(fields[2]);
      if (!state || !Number.isSafeInteger(processGroup)) return null;
      if (processGroup === pid && state !== 'Z' && state !== 'X') {
        members.push(Number(entry));
      }
    }
    return members;
  };
  const childClosed = () => closedDockerCliProcesses.has(child);
  const signalGroup = async (name) => {
    try { process.kill(-pid, name); } catch {}
    const members = await processGroupMembers();
    if (members) {
      for (const memberPid of members) {
        try { process.kill(memberPid, name); } catch {}
      }
    }
  };
  const waitForExit = async (waitMs) => {
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      const members = await processGroupMembers();
      if (childClosed() && members?.length === 0) return true;
      await new Promise((resolve) => setTimeout(resolve, Math.min(25, Math.max(1, deadline - Date.now()))));
    }
    const members = await processGroupMembers();
    return childClosed() && members?.length === 0;
  };

  // A process group can outlive its leader. Confirm live group membership via
  // /proc and require the ChildProcess close event, not only exitCode.
  const initialMembers = await processGroupMembers();
  if (childClosed() && initialMembers?.length === 0) return true;
  await signalGroup('SIGTERM');
  if (await waitForExit(graceMs)) return true;
  await signalGroup('SIGKILL');
  return waitForExit(graceMs);
}

function dockerArgs(config, scratchDir, cidFile, jobId, kind) {
  return [
    'run', '--interactive',
    '--cidfile', cidFile,
    '--name', `inone-feed-${jobId}`,
    '--network=none',
    '--read-only',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges:true',
    '--pids-limit', String(config.pidsLimit),
    '--memory', String(config.memoryBytes),
    '--memory-swap', String(config.memoryBytes),
    '--cpus', String(config.cpus),
    '--ulimit', `nofile=${config.nofile}:${config.nofile}`,
    '--user', `${config.uid}:${config.gid}`,
    '--tmpfs', `/tmp:rw,noexec,nosuid,nodev,size=${Math.min(config.scratchBytes, 64 * 1024 * 1024)}`,
    '--tmpfs', `/work:rw,noexec,nosuid,nodev,size=${config.scratchBytes},nr_inodes=128,uid=${config.uid},gid=${config.gid}`,
    '--workdir', '/work',
    '--env', `INONE_FEED_JOB_ID=${jobId}`,
    '--env', `INONE_FEED_KIND=${kind}`,
    config.image,
  ];
}

/**
 * Runs one Feed processing attempt in a fresh Docker container.
 *
 * openInput is called only after the hard deadline has started. The worker
 * receives plaintext bytes on stdin and writes candidates under /work.
 * stdout is a single bounded JSON manifest. The caller remains responsible
 * for validating candidate files and publishing encrypted output artifacts.
 */
export function createFeedWorkerSupervisor(options) {
  const config = validateConfig(options);
  const spawn = options.spawn ?? nodeSpawn;
  if (typeof spawn !== 'function') throw new TypeError('Feed worker spawn must be a function');
  if (process.platform !== 'linux') throw new Error('Feed worker supervisor requires Linux');
  if (typeof options.dockerPath !== 'string' || !path.isAbsolute(options.dockerPath)) {
    throw new TypeError('Feed worker dockerPath must be an absolute executable path');
  }

  return Object.freeze({
    async run({ jobId, kind, openInput, signal }) {
      assertAbortSignal(signal);
      if (!JOB_ID.test(jobId) || !['image', 'video'].includes(kind)
        || typeof openInput !== 'function') {
        throw new TypeError('Feed worker job arguments are invalid');
      }
      if (signal?.aborted) throw signal.reason ?? new Error('Feed worker job aborted');

      const startedAt = Date.now();
      let timer;
      let scratchDir;
      let child;
      let cidFile;
      let containerId;
      let input;
      let abortReason;
      let workerStdout = '';
      let workerStderr = '';
      let abortKillTimer;
      const controller = new AbortController();
      const abort = (reason) => {
        if (!controller.signal.aborted) {
          abortReason = reason instanceof Error ? reason : new Error('Feed worker job aborted');
          controller.abort(abortReason);
          if (Number.isSafeInteger(child?.pid) && child.pid > 0) {
            try { process.kill(-child.pid, 'SIGTERM'); }
            catch { try { child.kill('SIGTERM'); } catch {} }
            // Kill the entire detached Docker CLI group, not only its leader.
            // This also closes inherited stdio held by a surviving group member.
            abortKillTimer = setTimeout(() => {
              try { process.kill(-child.pid, 'SIGKILL'); }
              catch { try { child.kill('SIGKILL'); } catch {} }
            }, config.killGraceMs);
            abortKillTimer.unref?.();
          } else {
            child?.kill('SIGTERM');
          }
        }
      };
      const externalAbort = () => abort(signal.reason);
      signal?.addEventListener('abort', externalAbort, { once: true });
      timer = setTimeout(() => abort(new Error('Feed worker hard deadline exceeded')), config.timeoutMs);
      timer.unref?.();

      try {
        const controllers = await readFile(options.cgroupControllersPath ?? CGROUP_CONTROLLERS, 'utf8');
        for (const required of ['cpu', 'memory', 'pids']) {
          if (!controllers.split(/\s+/u).includes(required)) {
            throw new Error(`Feed worker requires cgroup v2 ${required} controller`);
          }
        }
        const scratchFilesystem = await statfs(config.scratchRoot);
        if (scratchFilesystem.type !== TMPFS_MAGIC) {
          throw new Error('Feed worker scratchRoot must reside on a dedicated, size- and inode-bounded tmpfs mount');
        }
        const scratchRootInfo = await lstat(config.scratchRoot);
        if (!scratchRootInfo.isDirectory() || scratchRootInfo.isSymbolicLink()
          || scratchRootInfo.gid !== config.gid
          || (scratchRootInfo.mode & 0o2000) === 0
          || (scratchRootInfo.mode & 0o007) !== 0) {
          throw new Error('Feed worker scratchRoot must be a private setgid directory owned by the configured worker group');
        }
        scratchDir = await mkdtemp(path.join(config.scratchRoot, 'inone-feed-'));
        await chmod(scratchDir, 0o770);
        cidFile = path.join(scratchDir, `container-${randomBytes(8).toString('hex')}.cid`);
        const openingInput = Promise.resolve().then(() => openInput({ signal: controller.signal }));
        openingInput.then((lateInput) => {
          if (controller.signal.aborted) lateInput?.destroy?.();
        }).catch(() => {});
        input = await Promise.race([
          openingInput,
          new Promise((_, reject) => {
            controller.signal.addEventListener('abort', () => reject(abortReason), { once: true });
          }),
        ]);
        if (!input || typeof input.pipe !== 'function') {
          throw new TypeError('Feed worker openInput must return a readable stream');
        }
        if (controller.signal.aborted) throw abortReason;

        const args = dockerArgs(config, scratchDir, cidFile, jobId, kind);
        child = spawn(options.dockerPath, args, {
          shell: false,
          detached: true,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C' },
        });

        let settleManifest;
        let manifestSettled = false;
        let protocolLine = null;
        const manifestPromise = new Promise((resolve, reject) => {
          settleManifest = (error, value) => {
            if (manifestSettled) return;
            manifestSettled = true;
            if (error) reject(error);
            else resolve(value);
          };
        });
        const outputPromise = new Promise((resolve, reject) => {
          let stdout = '';
          let stderr = '';
          let settled = false;
          const finish = (error, value) => {
            if (settled) return;
            settled = true;
            if (error) reject(error);
            else resolve(value);
          };
          child.stdout.on('data', (chunk) => {
            try {
              stdout = boundedAppend(stdout, chunk, MAX_PROTOCOL_BYTES, 'protocol');
              workerStdout = stdout;
              if (!manifestSettled) {
                const delimiter = stdout.indexOf('\n');
                if (delimiter >= 0) {
                  protocolLine = stdout.slice(0, delimiter);
                  if (stdout.slice(delimiter + 1).trim()) {
                    throw new Error('Feed worker emitted data after its protocol manifest');
                  }
                  let parsed;
                  try { parsed = JSON.parse(protocolLine); }
                  catch { throw new Error('Feed worker returned invalid JSON protocol'); }
                  settleManifest(null, parsed);
                }
              }
            } catch (error) {
              child.kill('SIGKILL');
              settleManifest(error);
              finish(error);
            }
          });
          child.stderr.on('data', (chunk) => {
            try {
              stderr = boundedAppend(stderr, chunk, MAX_STDERR_BYTES, 'diagnostics');
              workerStderr = stderr;
            }
            catch (error) {
              child.kill('SIGKILL');
              settleManifest(error);
              finish(error);
            }
          });
          child.once('error', (error) => {
            settleManifest(error);
            finish(error);
          });
          child.once('close', (code, exitSignal) => {
            closedDockerCliProcesses.add(child);
            if (!manifestSettled) {
              settleManifest(new Error('Feed worker exited without a complete protocol manifest'));
            }
            if (code !== 0) {
              finish(new Error(`Feed worker exited (code=${code}, signal=${exitSignal ?? 'none'}): ${stderr.slice(0, 1000)}`));
            } else finish(null, stdout);
          });
        });

        // The worker can exit while artifact-copy/acknowledgement is still in
        // progress. Attach a rejection observer immediately so a concurrent
        // Docker-control failure cannot turn this secondary rejection into an
        // unhandled rejection that masks the original failure.
        outputPromise.catch(() => {});
        const inputPromise = pipeline(input, child.stdin, { signal: controller.signal });
        const [manifest] = await Promise.all([manifestPromise, inputPromise]);
        if (controller.signal.aborted) throw abortReason;
        if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)
          || manifest.version !== 1 || !Array.isArray(manifest.artifacts)
          || manifest.artifacts.length === 0 || manifest.artifacts.length > 32) {
          throw new Error('Feed worker returned an invalid protocol manifest');
        }
        containerId = (await readFile(cidFile, 'utf8')).trim();
        if (!/^[a-f0-9]{12,64}$/u.test(containerId)) {
          throw new Error('Feed worker container ID file is invalid');
        }
        const candidateNames = new Set();
        for (const artifact of manifest.artifacts) {
          const name = artifact?.fileName;
          if (typeof name !== 'string' || !WORKER_FILE_NAME.test(name)
            || name === '.' || name === '..' || candidateNames.has(name)) {
            throw new Error('Feed worker manifest contains an unsafe or duplicate candidate filename');
          }
          candidateNames.add(name);
        }
        // Capture the live container and /work state immediately before artifact
        // transfer. Diagnostics are best-effort and must never replace the copy error.
        try {
          await options.onBeforeArtifactCopy?.({
            jobId,
            containerId,
            containerName: `inone-feed-${jobId}`,
            manifest,
            artifactNames: [...candidateNames],
            scratchDir,
            workerStdout,
            workerStderr,
          });
        } catch {
          // Preserve the primary worker/copy outcome if optional diagnostics fail.
        }
        // /work is tmpfs. Copy candidates before the worker exits, because Docker
        // drops tmpfs contents when the container stops.
        let copiedBytes = 0;
        for (const name of candidateNames) {
          const remainingBytes = config.scratchBytes - copiedBytes;
          if (remainingBytes <= 0) {
            throw new Error('Feed worker artifacts exceed the configured aggregate scratch byte limit');
          }
          const copied = await copyDockerArtifact(
            spawn,
            options.dockerPath,
            containerId,
            name,
            path.join(scratchDir, name),
            {
              signal: controller.signal,
              timeoutMs: config.timeoutMs,
              killGraceMs: config.killGraceMs,
              maxBytes: remainingBytes,
            },
          );
          copiedBytes += copied;
        }
        await dockerControl(spawn, options.dockerPath, [
          'exec', containerId, 'node', '-e',
          "require('node:fs').writeFileSync('/work/.inone-feed-copy-complete', 'ok')",
        ], {
          signal: controller.signal,
          timeoutMs: config.timeoutMs,
          killGraceMs: config.killGraceMs,
        });
        const protocol = await outputPromise;
        if (protocol !== `${protocolLine}\n`) {
          throw new Error('Feed worker emitted an unexpected protocol payload');
        }
        if (!await stopDockerCliProcessGroup(child, config.killGraceMs)) {
          const members = await dockerCliProcessGroupSnapshot(child.pid);
          throw new Error(
            'Feed worker Docker run process group termination could not be confirmed '
            + `(pid=${child.pid}, exitCode=${child.exitCode}, signalCode=${child.signalCode}, `
            + `closed=${closedDockerCliProcesses.has(child)}, members=${JSON.stringify(members)})`,
          );
        }
        await dockerControl(spawn, options.dockerPath, ['rm', containerId], {
          signal: controller.signal,
          timeoutMs: config.timeoutMs,
          killGraceMs: config.killGraceMs,
        });
        return Object.freeze({
          manifest,
          scratchDir,
          elapsedMs: Date.now() - startedAt,
          dockerCliProcessGroupDrained: true,
          cleanup: async () => rm(scratchDir, { recursive: true, force: true }),
        });
      } catch (error) {
        // Capture the live container before abort/cleanup can destroy the state
        // needed to explain an artifact-copy or worker-lifecycle failure.
        // Diagnostics are best-effort and must never replace the primary error.
        try {
          await options.onFailureDiagnostics?.({
            jobId,
            error: {
              name: error?.name ?? 'Error',
              message: error?.message ?? String(error),
              errors: error?.errors?.map((item) => item?.message ?? String(item)) ?? [],
            },
            containerId,
            containerName: `inone-feed-${jobId}`,
            cidFile,
            scratchDir,
            workerStdout,
            workerStderr,
            dockerCli: child ? {
              pid: child.pid ?? null,
              exitCode: child.exitCode ?? null,
              signalCode: child.signalCode ?? null,
              closed: closedDockerCliProcesses.has(child),
            } : null,
          });
        } catch {
          // Keep the original failure authoritative if evidence collection fails.
        }
        abort(error);
        const cleanupErrors = [];
        const cliStopped = await stopDockerCliProcessGroup(child, config.killGraceMs);
        if (!cliStopped) {
          cleanupErrors.push(new Error('Docker CLI process group termination could not be confirmed'));
        }
        try {
          containerId = (await readFile(cidFile, 'utf8')).trim();
        } catch {}
        // Use the deterministic container name even when Docker never completed
        // writing --cidfile. rm -f both stops and removes a still-running container.
        if (child) {
          try {
            await dockerControl(
              spawn,
              options.dockerPath,
              ['rm', '-f', `inone-feed-${jobId}`],
              { timeoutMs: 10_000, killGraceMs: config.killGraceMs },
            );
          } catch (cleanupError) {
            // Docker's explicit "No such container" response is positive evidence
            // that no named container remains. Daemon/timeout/permission errors
            // remain unresolved and must reach the caller.
            if (!/no such container/iu.test(cleanupError.message)) {
              cleanupErrors.push(new Error(
                `Docker container removal could not be confirmed (id=${containerId ?? 'cid-unavailable'}): ${cleanupError.message}`,
                { cause: cleanupError },
              ));
            }
          }
        }
        if (scratchDir) {
          try { await rm(scratchDir, { recursive: true, force: true }); }
          catch (cleanupError) {
            cleanupErrors.push(new Error('Feed worker scratch directory cleanup failed', { cause: cleanupError }));
          }
          scratchDir = null;
        }
        if (cleanupErrors.length) {
          throw new AggregateError(
            [abortReason ?? error, ...cleanupErrors],
            'Feed worker failed and container/process cleanup could not be fully confirmed',
          );
        }
        throw abortReason ?? error;
      } finally {
        clearTimeout(timer);
        clearTimeout(abortKillTimer);
        signal?.removeEventListener('abort', externalAbort);
        if (input && typeof input.destroy === 'function') input.destroy();
        if (scratchDir) {
          // A successful caller owns the scratch directory until it validates/copies outputs.
          if (controller.signal.aborted) {
            await rm(scratchDir, { recursive: true, force: true });
          }
        }
      }
    },
  });
}
