#!/usr/bin/env bash
set -euo pipefail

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

# Avoid Flutter's simulator VM-service/log-reader handshake. A dedicated app
# entrypoint runs the native WebRTC probe and writes a result into its sandbox.
smoke_dir="$RUNNER_TEMP/inone-ios-webrtc-smoke"
mkdir -p "$smoke_dir"
smoke_build_log="$smoke_dir/build.log"
smoke_build_status=0
flutter build ios --simulator --no-codesign --debug \
  --target=tool/ios_webrtc_runtime_smoke.dart --verbose >"$smoke_build_log" 2>&1 || smoke_build_status=$?
if [ "$smoke_build_status" -ne 0 ]; then
  tail -n 250 "$smoke_build_log" || true
  echo "::error::Dedicated iOS WebRTC smoke app build failed with exit code $smoke_build_status."
  exit "$smoke_build_status"
fi

app_bundle="build/ios/iphonesimulator/Runner.app"
firebase_config="ios/Runner/GoogleService-Info.plist"
if [ ! -s "$firebase_config" ]; then
  echo "::error::Checked-in Firebase iOS configuration was not installed into the generated Runner project."
  exit 1
fi
if [ ! -s "$app_bundle/GoogleService-Info.plist" ]; then
  echo "::error::GoogleService-Info.plist is missing from the built Runner.app resources."
  find "$app_bundle" -maxdepth 2 -iname '*GoogleService*' -print || true
  exit 1
fi

xcrun simctl install "$simulator_id" "$app_bundle"
container_path="$(xcrun simctl get_app_container "$simulator_id" com.inone.app data)"
result_file="$container_path/tmp/inone-ios-webrtc-runtime-smoke.json"
rm -f "$result_file"
xcrun simctl launch "$simulator_id" com.inone.app

deadline=$((SECONDS + 240))
while [ "$SECONDS" -lt "$deadline" ]; do
  if [ -s "$result_file" ]; then
    cp "$result_file" "$smoke_dir/result.json"
    python3 - "$result_file" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    result = json.load(source)
if result.get("status") != "passed":
    print(json.dumps(result, indent=2, sort_keys=True))
    raise SystemExit("::error::Native iOS WebRTC smoke reported failure.")
print(json.dumps(result, indent=2, sort_keys=True))
PY
    echo "iOS native WebRTC SDP fingerprint smoke=passed"
    exit 0
  fi
  sleep 2
done

echo "::error::Dedicated iOS WebRTC smoke did not publish a result within 4 minutes."
xcrun simctl spawn "$simulator_id" log show --last 5m --style compact --predicate 'process == "Runner"' \
  >"$smoke_dir/runner.log" 2>&1 || true
tail -n 200 "$smoke_dir/runner.log" || true
exit 124
