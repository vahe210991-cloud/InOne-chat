import fs from 'node:fs';
import path from 'node:path';

const projectFile = path.join(process.cwd(), 'ios', 'Runner.xcodeproj', 'project.pbxproj');
const podfile = path.join(process.cwd(), 'ios', 'Podfile');

for (const file of [projectFile, podfile]) {
  if (!fs.existsSync(file)) {
    throw new Error(`Generated iOS build configuration is missing: ${file}`);
  }
}

// OpenStep property-list keys containing brackets or wildcard characters must
// be quoted. An unquoted key makes CocoaPods' Xcode project parser fail.
const projectSetting = '"EXCLUDED_ARCHS[sdk=iphonesimulator*]" = x86_64;';
let projectSource = fs.readFileSync(projectFile, 'utf8');

// Repair the malformed line emitted by earlier versions of this script. This
// also makes reruns safe when the generated project already contains the bad
// entry from a previous invocation.
projectSource = projectSource.replace(
  /^(\s*)EXCLUDED_ARCHS\[sdk=iphonesimulator\*\](\s*=\s*x86_64;)/gm,
  '$1"EXCLUDED_ARCHS[sdk=iphonesimulator*]"$2',
);

if (!projectSource.includes(projectSetting)) {
  const blocks = projectSource.match(/buildSettings = \{/g) ?? [];
  if (blocks.length < 3) {
    throw new Error(`Unexpected Xcode project structure: found only ${blocks.length} build settings blocks`);
  }
  projectSource = projectSource.replace(
    /buildSettings = \{/g,
    `buildSettings = {\n\t\t\t\t${projectSetting}`,
  );
}
if (!projectSource.includes(projectSetting)) {
  throw new Error('Failed to restrict iOS Simulator builds to Apple Silicon arm64');
}
if (/^\s*EXCLUDED_ARCHS\[sdk=iphonesimulator\*\]/m.test(projectSource)) {
  throw new Error('Xcode project still contains an unquoted EXCLUDED_ARCHS build setting');
}
fs.writeFileSync(projectFile, projectSource, 'utf8');

let podfileSource = fs.readFileSync(podfile, 'utf8');
const podSetting = "config.build_settings['EXCLUDED_ARCHS[sdk=iphonesimulator*]'] = 'x86_64'";
if (!podfileSource.includes(podSetting)) {
  const marker = 'flutter_additional_ios_build_settings(target)';
  const markerIndex = podfileSource.indexOf(marker);
  if (markerIndex < 0 || podfileSource.indexOf(marker, markerIndex + marker.length) >= 0) {
    throw new Error('Expected exactly one Flutter CocoaPods post_install hook');
  }
  const lineEnd = podfileSource.indexOf('\n', markerIndex);
  if (lineEnd < 0) throw new Error('Malformed CocoaPods post_install hook');
  const insertion = `\n    target.build_configurations.each do |config|\n      ${podSetting}\n    end`;
  podfileSource = podfileSource.slice(0, lineEnd) + insertion + podfileSource.slice(lineEnd);
}
if (!podfileSource.includes(podSetting)) {
  throw new Error('Failed to restrict CocoaPods Simulator builds to Apple Silicon arm64');
}
fs.writeFileSync(podfile, podfileSource, 'utf8');

console.log('Configured iOS Simulator builds for arm64 only; x86_64 is excluded from Runner and CocoaPods.');
