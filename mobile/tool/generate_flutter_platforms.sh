#!/usr/bin/env bash
# Generate Flutter platform projects outside the existing application root.
# Usage: bash tool/generate_flutter_platforms.sh android,ios
set -euo pipefail

platforms="${1:?Usage: generate_flutter_platforms.sh <android[,ios]>}"
case "$platforms" in
  android|ios|android,ios) ;;
  *) echo "Unsupported Flutter platforms: $platforms" >&2; exit 2 ;;
esac

app_root="$(pwd)"
repo_root="$(git -C "$app_root" rev-parse --show-toplevel)"
scaffold_root="$(mktemp -d "${RUNNER_TEMP:-/tmp}/inone-flutter-scaffold.XXXXXX")"
trap 'rm -rf "$scaffold_root"' EXIT

generated_app="$scaffold_root/inone_mobile"
flutter create \
  --platforms="$platforms" \
  --project-name app \
  --org com.inone \
  --no-pub \
  "$generated_app"

IFS=',' read -r -a requested_platforms <<< "$platforms"
for platform in "${requested_platforms[@]}"; do
  test -d "$generated_app/$platform" || {
    echo "Flutter did not generate the requested $platform project" >&2
    exit 1
  }
  mkdir -p "$app_root/$platform"
  cp -a "$generated_app/$platform/." "$app_root/$platform/"
done

# Audio-only WebRTC calls require microphone permission; no camera permission is requested.
if [[ ",$platforms," == *",android,"* ]]; then
  manifest="$app_root/android/app/src/main/AndroidManifest.xml"
  test -s "$manifest" || { echo "Generated Android manifest is missing" >&2; exit 1; }
  grep -q 'android.permission.RECORD_AUDIO' "$manifest" || sed -i '/<manifest[^>]*>/a\    <uses-permission android:name="android.permission.RECORD_AUDIO" />' "$manifest"
  grep -q 'android.permission.MODIFY_AUDIO_SETTINGS' "$manifest" || sed -i '/<manifest[^>]*>/a\    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />' "$manifest"
fi
if [[ ",$platforms," == *",ios,"* ]]; then
  plist="$app_root/ios/Runner/Info.plist"
  test -s "$plist" || { echo "Generated iOS Info.plist is missing" >&2; exit 1; }
  # Use Python's plistlib so this scaffold step works on both Linux CI and macOS.
  python3 - "$plist" <<'PY'
import plistlib
import sys

plist_path = sys.argv[1]
with open(plist_path, "rb") as source:
    document = plistlib.load(source)
document.setdefault(
    "NSMicrophoneUsageDescription",
    "InOne uses the microphone for audio calls.",
)
with open(plist_path, "wb") as target:
    plistlib.dump(document, target, fmt=plistlib.FMT_XML, sort_keys=False)
PY
fi

# Install only the checked-in, validated Firebase client config for each requested
# native platform. This runs after scaffold generation and before any build step.
node "$app_root/tool/prepare_firebase_platforms.mjs" "$platforms" "$repo_root" "$app_root"
node "$app_root/tool/configure_firebase_native.mjs" "$platforms" "$app_root"

# Google iOS URL schemes are immutable after installation. Inject only the
# public client IDs from protected build variables into the generated plist.
# Never commit OAuth IDs, client secrets or Apple signing material.
if [[ ",$platforms," == *",ios,"* ]]; then
  python3 "$app_root/tool/test_native_provider_build_config.py"
  python3 "$app_root/tool/configure_native_provider_build_config.py" "$app_root/ios/Runner/Info.plist"
  node "$app_root/tool/prepare_ios_google_signin.mjs" "$app_root/ios"
fi

# Derive all native launcher assets from the single editable SVG brand master.
icon_python="python3"
if ! python3 -c "import cairosvg; from PIL import Image" >/dev/null 2>&1; then
  icon_venv="$scaffold_root/icon-venv"
  python3 -m venv "$icon_venv"
  "$icon_venv/bin/python" -m pip install --disable-pip-version-check --no-input -r "$app_root/tool/requirements-app-icons.txt"
  icon_python="$icon_venv/bin/python"
fi
"$icon_python" "$app_root/tool/generate_app_icons.py" "$repo_root" "$app_root" "$platforms"

# Scaffold generation must never modify dependency manifests or lockfiles.
git -C "$repo_root" diff --exit-code -- mobile/pubspec.yaml mobile/pubspec.lock
