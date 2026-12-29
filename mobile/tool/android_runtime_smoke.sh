#!/usr/bin/env sh
set -eu

diag_dir="/tmp/inone-android-runtime-diagnostics"
mkdir -p "$diag_dir"

# Keep Flutter and the shell on the same Android SDK / ADB server.
adb_bin="$(command -v adb)"
android_sdk="$(CDPATH= cd -- "$(dirname -- "$adb_bin")/.." && pwd)"
export ANDROID_HOME="$android_sdk"
export ANDROID_SDK_ROOT="$android_sdk"
export PATH="$(dirname "$adb_bin"):$PATH"
flutter config --android-sdk "$android_sdk"

adb start-server
timeout 90 adb wait-for-device
adb -s emulator-5554 get-state
timeout 60 flutter devices --device-timeout 60
# Remove any preinstalled app so Android cannot reject the test APK as a
# versionCode downgrade. These tests do not require notification grants.
adb uninstall com.inone.app >/dev/null 2>&1 || true
adb logcat -c || true
adb logcat -b all -v threadtime > "$diag_dir/logcat.txt" 2>&1 &
logcat_pid=$!

set +e
# Use Flutter's integration_test device runner rather than flutter drive's
# separate VMServiceFlutterDriver handshake. This keeps test execution on the
# device and avoids a second app launch/ADB reconnect between test phases.
timeout --signal=TERM --kill-after=30s 8m flutter test --reporter expanded -d emulator-5554 integration_test/mls_secure_store_test.dart
smoke_status=$?
if [ "$smoke_status" -eq 0 ]; then
  timeout --signal=TERM --kill-after=30s 8m flutter test --reporter expanded -d emulator-5554 integration_test/calls_webrtc_fingerprint_test.dart
  smoke_status=$?
fi

if [ "$smoke_status" -eq 0 ]; then
  engine_root="$GITHUB_WORKSPACE/inone-development-archive-0.6.0/engine"
  export INONE_AUTH_E2E_CONTROL_TOKEN="$(openssl rand -hex 32)"
  INONE_AUTH_E2E_PORT=18787 INONE_AUTH_E2E_CONTROL_PORT=18788 \
    node "$engine_root/scripts/auth-e2e-test-server.mjs" > "$diag_dir/auth-e2e-server.log" 2>&1 &
  auth_server_pid=$!
  ready=0
  for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl --fail --silent http://127.0.0.1:18787/healthz >/dev/null; then
      ready=1
      break
    fi
    sleep 2
  done
  if [ "$ready" -ne 1 ]; then
    echo "::error::Auth E2E Engine did not become ready."
    cat "$diag_dir/auth-e2e-server.log"
    smoke_status=1
  else
    # This generated debug-only manifest permits HTTP to the local Engine test server.
    # The committed/release Android manifest is not changed by this smoke test.
    manifest="android/app/src/main/AndroidManifest.xml"
    if [ -f "$manifest" ] && ! grep -q 'usesCleartextTraffic' "$manifest"; then
      sed -i 's/<application /<application android:usesCleartextTraffic="true" /' "$manifest"
    fi
    # Route host-side Engine services through ADB reverse. Emulator host aliases
    # (10.0.2.2) are not reliable on the hosted runner's isolated emulator network.
    # Device loopback is forwarded to the runner, avoiding dependence on emulator NAT.
    if adb -s emulator-5554 reverse tcp:18787 tcp:18787 &&
       adb -s emulator-5554 reverse tcp:18788 tcp:18788; then
      adb -s emulator-5554 reverse --list
      timeout --signal=TERM --kill-after=30s 8m flutter test --reporter expanded \
        --dart-define=INONE_AUTH_E2E_API_URL=http://127.0.0.1:18787 \
        --dart-define=INONE_AUTH_E2E_CONTROL_URL=http://127.0.0.1:18788 \
        --dart-define=INONE_AUTH_E2E_CONTROL_TOKEN="$INONE_AUTH_E2E_CONTROL_TOKEN" \
        -d emulator-5554 integration_test/auth_host_backend_e2e_test.dart
      smoke_status=$?
    else
      echo "::error::Could not establish ADB reverse forwards for the Auth E2E services."
      adb -s emulator-5554 reverse --list || true
      smoke_status=1
    fi
    adb -s emulator-5554 reverse --remove tcp:18787 >/dev/null 2>&1 || true
    adb -s emulator-5554 reverse --remove tcp:18788 >/dev/null 2>&1 || true
  fi
  kill "$auth_server_pid" 2>/dev/null || true
  wait "$auth_server_pid" 2>/dev/null || true
fi
set -e

kill "$logcat_pid" 2>/dev/null || true
wait "$logcat_pid" 2>/dev/null || true

if [ "$smoke_status" -ne 0 ]; then
  {
    echo "=== Android SDK / ADB selection ==="
    echo "ANDROID_HOME=$ANDROID_HOME"
    echo "ANDROID_SDK_ROOT=$ANDROID_SDK_ROOT"
    command -v adb || true
    adb version || true
    echo "=== Flutter device discovery ==="
    flutter devices --device-timeout 30 || true
    echo "=== adb devices ==="
    adb devices -l || true
    echo "=== app process memory ==="
    adb shell dumpsys meminfo com.inone.app || true
    echo "=== Android activity processes ==="
    adb shell dumpsys activity processes || true
    echo "=== host memory ==="
    free -h || true
    echo "=== emulator / adb processes ==="
    ps -eo pid,ppid,%cpu,%mem,rss,stat,etime,args | grep -E '[e]mulator|[q]emu|[a]db' || true
    echo "=== kernel OOM / emulator errors ==="
    sudo dmesg -T | grep -Ei 'oom|killed process|qemu|emulator|segfault|fatal' | tail -n 200 || true
    echo "=== emulator runner files ==="
    if [ -d /tmp/android-runner ]; then
      cp -a /tmp/android-runner "$diag_dir/emulator-runner"
      find /tmp/android-runner -maxdepth 3 -type f -print
    fi
  } > "$diag_dir/host-diagnostics.txt" 2>&1
  cat "$diag_dir/host-diagnostics.txt"
  tail -n 2000 "$diag_dir/logcat.txt" || true
fi

exit "$smoke_status"
