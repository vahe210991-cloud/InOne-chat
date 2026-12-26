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

# Use integration_test's native device runner. flutter drive launches the app
# with --start-paused and waits for a VMServiceFlutterDriver handshake, which
# stalled on macos-26 before the test body could run.
log="$RUNNER_TEMP/ios-webrtc-runtime-smoke.log"
set +e
timeout --signal=TERM --kill-after=30s 12m flutter test --reporter expanded --verbose \
  -d "$simulator_id" integration_test/calls_webrtc_fingerprint_test.dart > "$log" 2>&1
smoke_status=$?
set -e

tail -n 300 "$log" || true
if [ "$smoke_status" -ne 0 ]; then
  echo "::error::iOS WebRTC fingerprint integration test failed with exit code $smoke_status."
  echo "Recent Runner simulator logs:"
  xcrun simctl spawn "$simulator_id" log show --last 5m --style compact --predicate 'process == "Runner"' 2>/dev/null | tail -n 200 || true
  exit "$smoke_status"
fi
