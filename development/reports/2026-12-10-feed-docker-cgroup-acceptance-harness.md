# Feed isolated Docker / cgroup v2 acceptance harness

**Date:** 2026-12-10 (UTC+4)  
**Branch:** `work/feed-docker-cgroup-acceptance-2026-12-10`  
**Base:** Draft PR #254 head `3fbec0feee875e489dac38b06f4ed4b1686ccb70`  
**Current status:** isolated acceptance complete; exact-head run #53 PASS; independent evidence review complete. This does not authorize production activation.



## Current authoritative status — exact-head run #53 (2026-12-10)

**Acceptance head:** 2d8a1b09efc2bf4673a545251fa71403c179d11b  
**GitHub Actions:** [run #48504495378](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/48504495378) — **SUCCESS**  
**Artifact:** [feed-worker-acceptance-48504495378](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/48504495378/artifacts/16381761668)  
**Artifact ZIP SHA-256:** a209b88412ff1ae289f88fe3b60b8053a01d9a4d3b9e69342986f1a00bec49f3

All 14 workflow steps completed successfully on the exact head. Raw artifact reviewed.

### Scenario results

| Scenario / gate | Result and evidence |
|---|---|
| Normal worker protocol | PASS; manifest received, both artifacts copied while container was running, explicit copy acknowledgement, worker exit and Docker CLI process-group drain confirmed. |
| Pre-copy evidence | PASS; three independent pre-copy JSON records for normal/OOM/PID; inspect, logs, /work listing, worker UID/GID, both artifact stats and cgroup values captured before transfer. Every diagnostic check true. |
| Malformed manifest | PASS; rejected, named container explicitly absent, scratch root unchanged. |
| stdout overflow | PASS; bounded protocol rejected, container absent, scratch unchanged. |
| stderr overflow | PASS; bounded diagnostics rejected, container absent, scratch unchanged. |
| Hard timeout | PASS; hard deadline error preserved; container and cgroup absent; both captured host PIDs absent by /proc existence check; scratch unchanged. |
| OOM | PASS; child received SIGKILL; memory.max=134217728; memory.events oom_kill=1; artifacts copied before container exit. |
| PID exhaustion | PASS; pids.max=64, pids.current=64, pids.events max=1; 56 children started, shell hit Cannot fork, all child PIDs reaped and independently checked with stat(/proc/PID); remainingChildren=0. |
| External cancellation | PASS; cancellation reason preserved; container/cgroup absent; both captured host PIDs absent by /proc existence; scratch unchanged. |
| Orchestrator READY guard | PASS; 18/18 focused tests, including no READY finalization when Docker cleanup is unconfirmed. |
| PostgreSQL stale lease fencing | PASS; lease A token 1 cannot finalize/renew/release after lease B token 2; state remains processing and manifest empty after stale A; B alone finalizes READY; stale A cannot mutate READY; schema dropped. |
| PostgreSQL cleanup | PASS; daemon available, disposable container absent by inspect, socket directory absent, cleanup_confirmed=true. |
| Docker daemon loss/recovery | PASS on ephemeral runner; supervisor rejects while daemon unavailable and reports cleanup unconfirmed; Docker CLI process group drained; after daemon recovery container/cgroup/original PIDs absent and scratch directory absent; scratch root unchanged. |

### Container security evidence

Docker inspect confirms network=none, read-only root filesystem, CapDrop=ALL, no-new-privileges:true, UID/GID 65532, memory 128 MiB, CPU quota 1, PID limit 64, FD limit 128, and bounded /tmp and /work tmpfs. The PostgreSQL test container also used network=none and a temporary Unix socket only.

### Audit corrections validated by run #53

- Imported stat in the test worker and changed child PID reaping to accept only ENOENT as proof of absence.
- Changed timeout and cancellation cgroup/PID postchecks to fail closed on every error other than ENOENT.
- Changed Docker CLI process-group enumeration to treat only ENOENT as an exit race; other /proc errors or malformed records make the snapshot unknown and prevent cleanup confirmation.
- Changed daemon-loss recovery to verify each captured PID by direct stat(/proc/PID), not by reading its cgroup membership.
- The original /work/evidence.json copy failure remains resolved by the live-container copy/acknowledgement handshake. The latest run proves both artifact files existed immediately before copy.

### Acceptance conclusion

All configured isolated acceptance scenarios and available cleanup gates are PASS on the exact head. No configured manual gates remain. The artifact itself labels the result HARNESS_COMPLETED_REVIEW_REQUIRED because evidence review is required and this is not production readiness; that review is now complete for run #53.

No production worker or decoder was started. No production secrets, user media or production database were used. No Docker image was pushed to a registry. No production configuration was changed. PR #255 is approved by the owner for merge into its existing stacked base branch (PR #254); PR #254 itself remains Draft and is not being merged.


## Scope

Prepared a manual, opt-in acceptance harness for the Feed worker supervisor. It is isolated under `engine/acceptance/feed-worker`, is not imported by application startup, is not registered in npm scripts, and does not create or enable a GitHub Actions workflow.

## Exact-head review finding

Review of PR #254 found that `stopDockerCliProcessGroup` returned success as soon as the Docker CLI leader had an exit code. A process group can outlive its leader, so leader exit alone is not proof that the group has drained. The helper now checks the process group itself, sends TERM and then KILL when necessary, and requires both leader closure and process-group absence. A Docker CLI `error` event for a process that has already spawned now enters termination handling instead of settling immediately.

The acceptance driver also distinguishes Docker's explicit missing-container response from daemon/permission/transport failures. It must never interpret an unavailable Docker daemon as proof that a container is absent.

## Added harness

- `acceptance/feed-worker/Dockerfile`: dedicated test image; base image is supplied by the operator and must be digest-pinned.
- `acceptance/feed-worker/worker.mjs`: test-only worker protocol modes for normal output, malformed protocol, oversized stdout/stderr, long-running cancellation, memory pressure and PID pressure.
- `acceptance/feed-worker/run.mjs`: manual host driver for normal artifact handling, malformed/oversized protocol rejection, external cancellation, container absence, cgroup disappearance and host PID disappearance.
- `acceptance/feed-worker/README.md`: isolated-host prerequisites, image build/pin procedure, evidence requirements and manual gates for timeout, OOM, PID exhaustion, daemon loss and PostgreSQL stale-fence rejection.

The driver requires Linux root on a disposable host, cgroup v2 cpu/memory/pids controllers, Docker cgroup v2, an immutable worker image digest, an absolute Docker path and a private setgid scratch root. It creates a fresh evidence directory and fails closed on missing prerequisites.

## Safety boundaries

- No production container, media, database, bucket or credentials are used.
- No Docker daemon was contacted by this development session.
- No Docker image was built or pulled.
- No acceptance driver or worker mode was run.
- No tests, builds, migrations or GitHub Actions were run.
- No server startup, worker polling, decoder, media read route, privacy policy or READY behavior was activated or changed.
- No PR was merged.

## Required execution evidence

The harness is prepared but not accepted. Execution must occur on a disposable Linux cgroup v2 + Docker host. The following remain mandatory and are not covered by the first driver pass: hard timeout, OOMKilled + memory.events, pids.events under exhaustion, Docker daemon loss/recovery, scratch cleanup under daemon loss, and PostgreSQL stale fencing (old lease cannot publish READY after reassignment). Preserve raw inspect output, cgroup files, host process evidence, daemon logs and PostgreSQL transaction evidence.

## Result

**Source/harness preparation only. Runtime acceptance: NOT RUN. Production readiness: NOT CLAIMED. Worker and decoder remain disabled.**


## GitHub Actions execution attempts

### Run #1 — 48452644066

- Runner: ephemeral Ubuntu 24.04, Docker Engine 28.0.4, cgroup v2, systemd driver; cpu/memory/pids controllers present.
- Node.js 22.23.5 setup succeeded.
- Digest-pinned Node base image pull and dedicated test image build succeeded.
- Driver stopped before creating its evidence directory because it still accepted only `repository@sha256:...`, while the workflow intentionally supplied the local immutable Docker image ID `sha256:...`.
- Result: harness configuration failure; no worker container scenario was executed.

### Run #2 — 48452748125

- Image ID validation correction succeeded; the dedicated image built again.
- Driver entered the supervisor normal-artifact path.
- Runtime exposed a real lifecycle defect: the supervisor waited for the worker container to exit before calling `docker cp`, but `/work` is a tmpfs mount whose contents are not available for copying after container stop.
- Cleanup also reported that Docker CLI process-group drain was not confirmed.
- Result: acceptance FAILED; this is not a pass and no production-readiness claim is made.

### Corrections after run #2

- Supervisor now parses a newline-delimited manifest while the worker remains alive.
- It copies all declared artifacts from the live container, then sends a `docker exec` acknowledgement. The test worker waits for that acknowledgement before exiting, preserving tmpfs contents until copy completion.
- Docker CLI process-group confirmation now scans live `/proc` process-group membership, signals remaining members with TERM/KILL, and requires the child `close` event plus no live group members.
- The acceptance driver distinguishes missing-container evidence from Docker daemon errors and records scratch-root cleanup.

### Run #3 — 48453377850

- Head commit: `dfc07c412853b4336b288b848e0b774fb3ff591f`.
- Status at report update: **PENDING**; no job result available yet.
- No scenario from this attempt is counted as passed until the run completes and its evidence is reviewed.

The timeout, OOM/memory.events, pids.events, daemon outage/recovery and PostgreSQL stale-fence gates remain unexecuted. Worker and decoder remain disabled.


## Run #42 — 48497950677 (2026-12-10): all configured acceptance gates passed

- Head: `cd33b1b897b0b973da13fc0dfaa6a5db51687ea3`; GitHub Actions: **SUCCESS**, all 14 functional workflow steps completed.
- Artifact: [feed-worker-acceptance-48497950677](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/48497950677/artifacts/16379495404), SHA-256 `14530b3b967e79f9765652bbc3a2f505fcb7e15b022342b3c340447355042821`.
- `RESULT.json` contains 10 scenarios, `excludedManualGates=[]`, `postgresStaleLeaseStatus=PASS`, `daemonLossRecoveryStatus=PASS`, and `cleanupWhileDaemonUnavailableStatus=PASS`.
- Hard timeout snapshot captured both host cgroup PIDs `3747,3766`; post-state confirmed both gone, container absent, cgroup absent and scratch root unchanged.
- External cancellation snapshot captured both host cgroup PIDs `4171,4189`; post-state confirmed both gone, container absent, cgroup absent and scratch root unchanged.
- Daemon-loss snapshot captured host PIDs `5003,5060`. Docker service/socket were stopped on the ephemeral runner; supervisor rejected with an AggregateError containing `Cannot connect to the Docker daemon` and `Docker container removal could not be confirmed`. After daemon recovery, container was explicitly not found, cgroup was absent, both original PIDs were gone, scratch directory was absent and scratch root unchanged.
- Orchestrator TAP: 6/6 PASS, including the case proving `finalizeReady` is never called when Docker cleanup is unconfirmed.
- PostgreSQL stale fencing: A token 1, B token 2; A finalize/renew/release all false after reassignment; B alone finalizes READY; stale A cannot mutate READY; temporary schema dropped.
- PostgreSQL cleanup evidence: daemon available, container absent, socket directory absent, `cleanup_confirmed=true`.
- OOM: child SIGKILL, `memory.max=134217728`, `oom_kill=1`. PID exhaustion: `pids.max=64`, `pids.current=64`, `pids.events max=1`, 56 children reaped.
- Docker inspect confirms network none, read-only rootfs, cap-drop ALL, no-new-privileges, UID/GID 65532, memory 128 MiB, CPU 1, PID 64, FD 128, bounded tmpfs.
- Original `/work/evidence.json` failure root cause: supervisor copied tmpfs artifacts after container exit. Fixed by parsing manifest while live, copying before exit, and requiring an explicit in-container acknowledgement. Repeat run proves artifact transfer works.
- A second race in test evidence was fixed: hang worker waits for child spawn and harness waits until both host PIDs appear in `cgroup.procs` before timeout/cancel/daemon-loss. Run #42 proves both PIDs disappear.
- Follow-up commit `fed242394bf7c91bf5174b488cccce08885d6b46` adds best-effort diagnostics immediately before artifact copy: inspect, logs, /work listing, worker identity, artifact stats and cgroup values. This change is **not yet executed**; it requires a fresh workflow run and evidence review.
- PR #255 remains Draft and unmerged. Production worker/decoder remain disabled. Final independent audit remains open until the pre-copy diagnostics change is exercised and the full PR diff is reviewed.


## Run #43 — 48498785941 (2026-12-10): pre-copy diagnostics verified; focused test step exposed timer-test issue

- Head: `fed242394bf7c91bf5174b488cccce08885d6b46`; workflow conclusion: **FAIL** at step 8, after Docker driver success.
- The new `onBeforeArtifactCopy` callback was exercised and produced three independent files for normal, OOM and PID scenarios. Each file records `stage=immediately-before-artifact-copy`, successful Docker inspect, `/work` listing, worker identity, evidence/result stats, and cgroup controller values. In all three, both `evidence.json` and `result.bin` existed before the copy began.
- The workflow then ran 18 focused unit tests: 16 passed, 2 were cancelled by Node's test runner because the Feed lease heartbeat uses an intentionally `unref()`'d interval and the test had no referenced event-loop handle while waiting for renewal.
- This is a test-lifecycle issue, not a production lease failure. The production timer remains unref'd intentionally. The two affected tests now hold a test-only keepalive interval and await `watch.stop()`.
- Added the Feed test-file path to the acceptance workflow trigger so changes to these relevant tests rerun the acceptance job.
- PostgreSQL and daemon-loss steps were skipped in run #43 because the focused unit step failed first. Run #43 is not counted as a full acceptance pass.


## Independent audit finding — PID reaping assertion (2026-12-10)

- During review of run #48500785447, found that `worker.mjs` used `stat('/proc/' + pid)` in the post-reap PID verification loop but did not import `stat` from `node:fs/promises`.
- Because the loop catches per-PID lookup errors, the resulting `ReferenceError` was interpreted as "PID absent". This made the `remainingChildren=0` assertion insufficient evidence even though the shell also sends SIGKILL and waits for its children.
- Corrective change: explicitly import `stat`; the loop now distinguishes an actual `ENOENT` from any other error and fails closed on unexpected lookup errors. Re-run PID exhaustion and all configured acceptance gates before merge.
- Run #48500785447 remains a successful workflow execution, but its PID reaping postcondition is **NOT ACCEPTED** due this audit finding. Do not treat its PID evidence as final until the corrected head passes.
- PR #255 remains Draft and unmerged pending corrected evidence and a fresh exact-head audit.


## Follow-up audit finding — fail-closed host PID/cgroup verification

- A second review found the same broad-catch weakness in `run.mjs` timeout and cancellation postconditions: arbitrary `stat()` failures were interpreted as missing cgroups/PIDs.
- Corrective change: only `ENOENT` is accepted as proof of absence; permission, I/O and other errors now fail the acceptance run. This applies to both cgroup-directory polling/final checks and every captured host PID.
- The corrected head must complete the full workflow; previous run #48500785447 remains non-accepted for these PID/cgroup absence postconditions.


## Follow-up audit finding — Docker CLI process-group enumeration

- Exact-head review found `stopDockerCliProcessGroup()` skipped every per-process `/proc/<pid>/stat` read error. A non-ENOENT error could therefore hide a live Docker CLI descendant and allow an incomplete process-group snapshot.
- Corrective change: only ENOENT (a process that exited during enumeration) is skipped. Other read failures or malformed stat records return an unknown snapshot, which the shutdown confirmation treats as failure. This preserves fail-closed cleanup semantics.
- Require a fresh full acceptance run and review of process-group evidence before merge.


## Follow-up audit finding — daemon-loss PID absence proof

- Review of the daemon-loss recovery gate found it previously treated any failure reading `/proc/<pid>/cgroup` as proof that the original host PID had exited. A live PID with an inaccessible cgroup file could therefore be omitted.
- Corrective change: after daemon recovery, directly `stat('/proc/<pid>')` for every captured PID. Only ENOENT proves process absence; all other errors fail closed. This is stronger than checking whether a process remains in the original cgroup.
- Run #48504087703 passed the earlier daemon-loss implementation but is not accepted as final PID-absence proof. A new exact-head full workflow run is required.


## Merge result — PR #255 (2026-12-10)

- Owner-authorized PR #255 was marked Ready for review and merged into its existing stacked base branch.
- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/255
- Merge commit: 224b7cf0672b8d91c9250e041832141c8e0ff6f0
- Target branch: work/feed-docker-termination-evidence-2026-12-10 (the head branch of PR #254).
- PR #255 is CLOSED/MERGED. PR #254 remains OPEN/DRAFT/UNMERGED. No other PR was merged.
- The acceptance code head remains 2d8a1b09efc2bf4673a545251fa71403c179d11b; the documentation-only commit ae0cd19ec544f6e45e6358411c30380d72e75030 was merged as part of PR #255.
- No production worker/decoder activation. No production secrets, media, databases or configuration used.
