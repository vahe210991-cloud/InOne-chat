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
# This probe reads local/remote SDP but deliberately does not enable media.
timeout --signal=TERM --kill-after=30s 10m flutter drive \
  --no-dds \
  --driver=test_driver/integration_test.dart \
  --target=integration_test/calls_webrtc_fingerprint_test.dart \
  -d "$simulator_id"
