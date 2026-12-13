import { spawn as nodeSpawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { chmod, lstat, mkdtemp, readFile, readdir, rm, statfs } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';

const IMAGE_DIGEST = /^(?:.+@)?sha256:[a-f0-9]{64}$/u;
const JOB_ID = /^[a-f0-9]{32}$/u;
const CGROUP_CONTROLLERS = '/sys/fs/cgroup/cgroup.controllers';
const TMPFS_MAGIC = 0x01021994;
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

function isDockerContainerNotFound(error) {
  return /no such (?:object|container)/iu.test(String(error?.message ?? ''));
}

function assertAbortSignal(signal) {
  if (signal !== undefined && (!signal || typeof signal.addEventListener !== 'function')) {
    throw new TypeError('Feed worker signal must be an AbortSignal');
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
      if (processGroup === pid && state !== 'Z' && state !== 'X') members.push(Number(entry));
    }
    return members;
  };
  const childClosed = () => closedDockerCliProcesses.has(child);
  const signalGroup = async (name) => {
    try { process.kill(-pid, name); } catch {}
    const members = await processGroupMembers();
    if (members) for (const memberPid of members) {
      try { process.kill(memberPid, name); } catch {}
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

  const initialMembers = await processGroupMembers();
  if (childClosed() && initialMembers?.length === 0) return true;
  await signalGroup('SIGTERM');
  if (await waitForExit(graceMs)) return true;
  await signalGroup('SIGKILL');
  return waitForExit(graceMs);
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

async function dockerControl(spawn, dockerPath, args, { signal, timeoutMs = 10_000, killGraceMs = 500, stdoutFile = null } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(dockerPath, args, {
      shell: false,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', stdoutFile ? 'pipe' : 'ignore', 'pipe'],
      env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C' },
    });
    let stderr = '';
    let settled = false;
    let deadline;
    let killTimer;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      signal?.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve();
    };
    const killGroup = (name) => {
      try { process.kill(-child.pid, name); }
      catch { try { child.kill(name); } catch {} }
    };
    const terminate = (reason) => {
      killGroup('SIGTERM');
      killTimer = setTimeout(() => killGroup('SIGKILL'), killGraceMs);
      killTimer.unref?.();
      finish(reason);
    };
    const onAbort = () => terminate(signal.reason instanceof Error
      ? signal.reason : new Error('Feed worker Docker control was aborted'));
    if (signal?.aborted) {
      terminate(signal.reason);
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    deadline = setTimeout(() => terminate(new Error('Feed worker Docker control deadline exceeded')), timeoutMs);
    deadline.unref?.();
    let stdoutPromise = Promise.resolve();
    if (stdoutFile) {
      const output = createWriteStream(stdoutFile, { flags: 'wx', mode: 0o600 });
      stdoutPromise = pipeline(child.stdout, output, { signal });
      stdoutPromise.catch((error) => terminate(error));
    }
    child.stderr?.on('data', (chunk) => {
      try { stderr = boundedAppend(stderr, chunk, 4096, 'Docker control diagnostics'); }
      catch (error) { terminate(error); }
    });
    child.once('error', finish);
    child.once('close', async (code, exitSignal) => {
      closedDockerCliProcesses.add(child);
      clearTimeout(killTimer);
      try { await stdoutPromise; }
      catch (error) { finish(error); return; }
      if (code !== 0) {
        finish(new Error(`Feed worker Docker control failed (code=${code}, signal=${exitSignal ?? 'none'}): ${stderr.slice(0, 1000)}`));
        return;
      }
      try {
        if (!await stopDockerCliProcessGroup(child, killGraceMs)) {
          throw new Error('Feed worker Docker control process group did not drain');
        }
        finish();
      } catch (error) {
        finish(error);
      }
    });
  });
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
      let abortKillTimer;
      let scratchDir;
      let child;
      let cidFile;
      let containerId;
      let workerStdout = '';
      let workerStderr = '';
      let input;
      let abortReason;
      const controller = new AbortController();
      const abort = (reason) => {
        if (!controller.signal.aborted) {
          abortReason = reason instanceof Error ? reason : new Error('Feed worker job aborted');
          controller.abort(abortReason);
          if (child?.pid) {
            const signalProcessGroup = (signalName) => {
              try { process.kill(-child.pid, signalName); }
              catch { try { child.kill(signalName); } catch {} }
            };
            signalProcessGroup('SIGTERM');
            abortKillTimer = setTimeout(() => {
              if (child && child.exitCode === null) signalProcessGroup('SIGKILL');
            }, config.killGraceMs);
            abortKillTimer.unref?.();
            child.once('close', () => clearTimeout(abortKillTimer));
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

        let resolveManifest;
        let rejectManifest;
        let manifestLine = null;
        const manifestPromise = new Promise((resolve, reject) => {
          resolveManifest = resolve;
          rejectManifest = reject;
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
              if (manifestLine === null) {
                const newline = stdout.indexOf('\n');
                if (newline >= 0) {
                  if (newline !== stdout.length - 1) {
                    throw new Error('Feed worker emitted bytes after its manifest line');
                  }
                  manifestLine = stdout.slice(0, newline);
                  resolveManifest(manifestLine);
                }
              } else if (stdout.length > manifestLine.length + 1) {
                throw new Error('Feed worker emitted bytes after its manifest line');
              }
            } catch (error) {
              rejectManifest(error);
              child.kill('SIGKILL');
              finish(error);
            }
          });
          child.stderr.on('data', (chunk) => {
            try {
              stderr = boundedAppend(stderr, chunk, MAX_STDERR_BYTES, 'diagnostics');
              workerStderr = stderr;
            }
            catch (error) {
              rejectManifest(error);
              child.kill('SIGKILL');
              finish(error);
            }
          });
          child.once('error', (error) => {
            rejectManifest(error);
            finish(error);
          });
          child.once('close', (code, exitSignal) => {
            closedDockerCliProcesses.add(child);
            if (manifestLine === null) {
              rejectManifest(new Error('Feed worker exited before emitting its manifest'));
            }
            if (code !== 0) finish(new Error(`Feed worker exited (code=${code}, signal=${exitSignal ?? 'none'}): ${stderr.slice(0, 1000)}`));
            else finish(null, stdout);
          });
        });
        // The worker remains alive after emitting its manifest until the host
        // has copied every candidate and acknowledges that copy inside /work.
        outputPromise.catch(() => {});

        const inputPromise = pipeline(input, child.stdin, { signal: controller.signal });
        const [protocolLine] = await Promise.all([manifestPromise, inputPromise]);
        if (controller.signal.aborted) throw abortReason;
        let manifest;
        try { manifest = JSON.parse(protocolLine); }
        catch { throw new Error('Feed worker returned invalid JSON protocol'); }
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
        if (typeof options.onBeforeArtifactCopy === 'function') {
          await options.onBeforeArtifactCopy({
            jobId,
            containerId,
            containerName: `inone-feed-${jobId}`,
            manifest,
            artifactNames: [...candidateNames],
            workerStdout,
            workerStderr,
            scratchDir,
          });
        }
        for (const name of candidateNames) {
          // Stream artifacts from the live tmpfs mount. Docker archive copy
          // does not consistently expose files on a running container tmpfs.
          await dockerControl(spawn, options.dockerPath, [
            'exec', containerId, '/bin/sh', '-c',
            'test -f "$1" && test ! -L "$1" && exec /bin/cat -- "$1"',
            'inone-feed-copy', `/work/${name}`,
          ], {
            signal: controller.signal,
            timeoutMs: config.timeoutMs,
            killGraceMs: config.killGraceMs,
            stdoutFile: path.join(scratchDir, name),
          });
        }
        await dockerControl(spawn, options.dockerPath, [
          'exec', containerId, '/bin/touch', '/work/.inone-feed-copy-complete',
        ], {
          signal: controller.signal,
          timeoutMs: config.timeoutMs,
          killGraceMs: config.killGraceMs,
        });
        const protocol = await outputPromise;
        if (protocol !== `${protocolLine}\n`) {
          throw new Error('Feed worker protocol changed after its copy acknowledgement');
        }
        const dockerCliProcessGroupDrained = await stopDockerCliProcessGroup(child, config.killGraceMs);
        if (!dockerCliProcessGroupDrained) {
          throw new Error('Feed worker Docker CLI process group did not drain');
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
        try {
          if (typeof options.onFailureDiagnostics === 'function') {
            await options.onFailureDiagnostics({
              jobId,
              error,
              containerId,
              containerName: `inone-feed-${jobId}`,
              cidFile,
              scratchDir,
              dockerCli: child ? { pid: child.pid, exitCode: child.exitCode } : null,
              workerStdout,
              workerStderr,
            });
          }
        } catch {}
        abort(error);
        try {
          containerId = (await readFile(cidFile, 'utf8')).trim();
        } catch {}
        const cleanupErrors = [];
        if (child?.pid) {
          let processGroupDrained = false;
          try { processGroupDrained = await stopDockerCliProcessGroup(child, config.killGraceMs); }
          catch {}
          if (!processGroupDrained) {
            cleanupErrors.push(new Error('Docker CLI process group termination could not be confirmed'));
          }
        }
        if (child) {
          const containerTarget = /^[a-f0-9]{12,64}$/u.test(containerId ?? '')
            ? containerId : `inone-feed-${jobId}`;
          try { await dockerControl(spawn, options.dockerPath, ['kill', containerTarget]); } catch {}
          try { await dockerControl(spawn, options.dockerPath, ['rm', '-f', containerTarget]); } catch {}
          let containerAbsent = false;
          let inspectFailure = null;
          try {
            await dockerControl(spawn, options.dockerPath, ['inspect', containerTarget]);
          } catch (inspectError) {
            containerAbsent = isDockerContainerNotFound(inspectError);
            if (!containerAbsent) inspectFailure = inspectError?.message ?? String(inspectError);
          }
          if (!containerAbsent) {
            cleanupErrors.push(new Error(
              'Docker container removal could not be confirmed'
              + (inspectFailure ? ': ' + inspectFailure : ''),
            ));
          }
        }
        if (cleanupErrors.length) {
          throw new AggregateError(
            [error, ...cleanupErrors],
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
