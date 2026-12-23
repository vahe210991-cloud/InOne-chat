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
xcrun simctl boot "$simulator_id" 2>/dev/null || true
xcrun simctl bootstatus "$simulator_id" -b
flutter devices --device-timeout 60

# Exercise the native flutter_webrtc plugin and the exact SDP parser on iOS.
# The integration test emits a bounded START/OK/FAILED marker around every
# native bridge call, making simulator-only stalls attributable to one API.
# A command timeout is a final safety net; it is not treated as a passing probe.
set +e
python3 - "$simulator_id" <<'PY'
import subprocess
import sys

command = [
    "flutter",
    "drive",
    "--verbose",
    "--no-dds",
    "--driver=test_driver/integration_test.dart",
    "--target=integration_test/calls_webrtc_fingerprint_test.dart",
    "-d",
    sys.argv[1],
]
try:
    result = subprocess.run(command, check=False, timeout=12 * 60)
    smoke_status = result.returncode
except subprocess.TimeoutExpired:
    print("::error::iOS WebRTC fingerprint probe exceeded its 12-minute command timeout.")
    smoke_status = 124
sys.exit(smoke_status)
PY
smoke_status=$?
set -e

if [ "$smoke_status" -ne 0 ]; then
  echo "::error::iOS WebRTC fingerprint probe failed with exit code $smoke_status."
  echo "Recent Runner simulator logs:"
  xcrun simctl spawn "$simulator_id" log show --last 5m --style compact --predicate 'process == "Runner"' 2>/dev/null | tail -n 200 || true
  exit "$smoke_status"
fi
