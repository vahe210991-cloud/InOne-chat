#!/usr/bin/env bash
set -euo pipefail

# Select an available iPhone simulator from the Xcode image instead of
# hard-coding a model/OS version that may change on macos-26 runners.
simulator_id="$(
  xcrun simctl list devices available --json |
    python3 -c 'import json,sys; data=json.load(sys.stdin); devices=[d for group in data.get("devices",{}).values() for d in group if d.get("isAvailable") and d.get("name","").startswith("iPhone")]; print(devices[0]["udid"] if devices else "")'
)"
if [ -z "$simulator_id" ]; then
  echo "::error::No available iPhone simulator was found on this Xcode runner."
  xcrun simctl list devices available
  exit 1
fi

echo "Using iOS simulator: $simulator_id"
# Hosted macOS 26 runners can retain a simulator stuck in first-boot migration.
# Erase this disposable CI simulator so the test starts from a clean device state.
xcrun simctl shutdown "$simulator_id" 2>/dev/null || true
xcrun simctl erase "$simulator_id"
xcrun simctl boot "$simulator_id" 2>/dev/null || true
python3 - "$simulator_id" <<'PY'
import subprocess
import sys

try:
    subprocess.run(
        ["xcrun", "simctl", "bootstatus", sys.argv[1], "-b"],
        check=True,
        timeout=300,
    )
except subprocess.TimeoutExpired:
    raise SystemExit("::error::iOS simulator did not finish clean first boot within 5 minutes.")
PY
flutter devices --device-timeout 60

# Use integration_test's native device runner. flutter drive launches the app
# with --start-paused and waits for a VMServiceFlutterDriver handshake, which
# stalled on macos-26 before the test body could run.
log="$RUNNER_TEMP/ios-webrtc-runtime-smoke.log"
set +e
python3 - "$simulator_id" "$log" <<'PY'
import os
import signal
import subprocess
import sys
import time

simulator_id, log_path = sys.argv[1:]
command = [
    "flutter",
    "test",
    "--reporter",
    "expanded",
    "--verbose",
    "--no-dds",
    "-d",
    simulator_id,
    "integration_test/calls_webrtc_fingerprint_test.dart",
]
with open(log_path, "w", encoding="utf-8") as output:
    process = subprocess.Popen(
        command,
        stdout=output,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    try:
        smoke_status = process.wait(timeout=8 * 60)
    except subprocess.TimeoutExpired:
        # Kill Flutter and every child it spawned (including xcodebuild/simctl)
        # so a timed-out test cannot leave an orphan runner on the hosted agent.
        try:
            os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        try:
            process.wait(timeout=20)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            process.wait()
        output.write("\\n::error::iOS WebRTC integration test exceeded its 8-minute diagnostic timeout.\\n")
        smoke_status = 124
sys.exit(smoke_status)
PY
smoke_status=$?
set -e

tail -n 300 "$log" || true
if [ "$smoke_status" -ne 0 ]; then
  echo "::error::iOS WebRTC fingerprint integration test failed with exit code $smoke_status."
  echo "Recent Runner simulator logs:"
  xcrun simctl spawn "$simulator_id" log show --last 5m --style compact --predicate 'process == "Runner"' 2>/dev/null | tail -n 200 || true
  exit "$smoke_status"
fi
