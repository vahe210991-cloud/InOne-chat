import fs from 'node:fs';
import path from 'node:path';

const platformsArg = process.argv[2];
const appRoot = path.resolve(process.argv[3] || '');
if (!platformsArg || !process.argv[3]) {
  throw new Error('Usage: node tool/configure_firebase_native.mjs <android[,ios]> <mobile-root>');
}
const platforms = platformsArg.split(',');
if (platforms.some((value) => value !== 'android' && value !== 'ios') ||
    new Set(platforms).size !== platforms.length) {
  throw new Error('Unsupported or duplicate platform list: ' + platformsArg);
}

function addGradlePlugin(file, pluginId, declaration) {
  let source = fs.readFileSync(file, 'utf8');
  if (source.includes(pluginId)) return;
  const block = source.match(/plugins\s*\{[\s\S]*?\}/);
  if (!block) throw new Error('Gradle plugins block missing: ' + file);
  const index = block.index + block[0].indexOf('{') + 1;
  source = source.slice(0, index) + '\n    ' + declaration + source.slice(index);
  fs.writeFileSync(file, source);
  if (!fs.readFileSync(file, 'utf8').includes(pluginId)) {
    throw new Error('Could not install Gradle plugin ' + pluginId);
  }
}

function configureAndroid() {
  const root = path.join(appRoot, 'android');
  const settings = path.join(root, 'settings.gradle.kts');
  const appGradle = path.join(root, 'app', 'build.gradle.kts');
  const manifest = path.join(root, 'app', 'src', 'main', 'AndroidManifest.xml');
  for (const file of [settings, appGradle, manifest]) {
    if (!fs.existsSync(file)) throw new Error('Generated Android file missing: ' + file);
  }
  addGradlePlugin(
    settings,
    'com.google.gms.google-services',
    'id("com.google.gms.google-services") version "4.6.0" apply false',
  );
  addGradlePlugin(
    appGradle,
    'com.google.gms.google-services',
    'id("com.google.gms.google-services")',
  );
  // Firebase Android Messaging 26.x requires API 24 or newer.
  let appSource = fs.readFileSync(appGradle, 'utf8');
  const minSdkLine = appSource.match(/^([	 ]*)minSdk(?:Version)?\s*=\s*[^\r\n]+/m);
  if (minSdkLine) {
    appSource = appSource.replace(
      /^([	 ]*)minSdk(?:Version)?\s*=\s*[^\r\n]+/m,
      '$1minSdk = 24',
    );
  } else {
    const defaultConfigIndex = appSource.search(/defaultConfig\s*\{/);
    if (defaultConfigIndex < 0) {
      throw new Error('Generated Android app Gradle file has no defaultConfig block');
    }
    const configOpen = appSource.indexOf('{', defaultConfigIndex);
    appSource = appSource.slice(0, configOpen + 1) +
      '\n        minSdk = 24' + appSource.slice(configOpen + 1);
  }
  if (!/^([	 ]*)minSdk\s*=\s*24$/m.test(appSource)) {
    throw new Error('Failed to enforce Android minSdk 24');
  }
  fs.writeFileSync(appGradle, appSource);
  let xml = fs.readFileSync(manifest, 'utf8');
  for (const permission of [
    'android.permission.INTERNET',
    'android.permission.POST_NOTIFICATIONS',
  ]) {
    if (!xml.includes('android:name="' + permission + '"')) {
      xml = xml.replace(
        /<manifest\b[^>]*>/,
        (tag) => tag + '\n    <uses-permission android:name="' + permission + '" />',
      );
    }
  }
  const metadata = [
    ['firebase_messaging_installation_id_enabled', 'true'],
    ['firebase_messaging_auto_init_enabled', 'false'],
    ['firebase_analytics_collection_enabled', 'false'],
  ];
  for (const [name, value] of metadata) {
    const marker = 'android:name="' + name + '"';
    const markerIndex = xml.indexOf(marker);
    const expectedTag =
      '<meta-data android:name="' + name + '" android:value="' + value + '" />';
    if (markerIndex >= 0) {
      const tagStart = xml.lastIndexOf('<meta-data', markerIndex);
      const tagEnd = xml.indexOf('/>', markerIndex);
      if (tagStart < 0 || tagEnd < 0) {
        throw new Error('Malformed Android Firebase metadata element: ' + name);
      }
      xml = xml.slice(0, tagStart) + expectedTag + xml.slice(tagEnd + 2);
    } else {
      const applicationClose = xml.lastIndexOf('</application>');
      if (applicationClose < 0) {
        throw new Error('Android application element is missing');
      }
      xml = xml.slice(0, applicationClose) +
        '    ' + expectedTag + '\n' +
        xml.slice(applicationClose);
    }
  }
  fs.writeFileSync(manifest, xml);
  if (!xml.includes('android.permission.INTERNET') ||
      !xml.includes('android.permission.POST_NOTIFICATIONS') ||
      metadata.some(([name, value]) =>
        !xml.includes('<meta-data android:name="' + name + '" android:value="' + value + '" />'))) {
    throw new Error('Android Firebase FID/auto-init/permission configuration is incomplete');
  }
}

function ensurePlistBoolean(plist, key, value) {
  const expected = '\t<key>' + key + '</key>\n\t<' + (value ? 'true' : 'false') + '/>';
  const pattern = new RegExp('<key>' + key + '</key>\\s*<(?:true|false)\\s*/>');
  if (pattern.test(plist)) return plist.replace(pattern, expected);
  const rootClose = plist.lastIndexOf('</dict>');
  if (rootClose < 0) throw new Error('iOS Info.plist root dictionary is missing');
  return plist.slice(0, rootClose) + expected + '\n' + plist.slice(rootClose);
}

function configureIos() {
  const root = path.join(appRoot, 'ios');
  const project = path.join(root, 'Runner.xcodeproj', 'project.pbxproj');
  const info = path.join(root, 'Runner', 'Info.plist');
  const entitlements = path.join(root, 'Runner', 'Runner.entitlements');
  if (!fs.existsSync(project) || !fs.existsSync(info)) {
    throw new Error('Generated iOS Xcode project or Info.plist is missing');
  }

  const fileRef = 'F1A2B3C4D5E6478899AABB01';
  const buildFile = 'F1A2B3C4D5E6478899AABB02';
  const entitlementRef = 'F1A2B3C4D5E6478899AABB03';
  let pbx = fs.readFileSync(project, 'utf8');

  if (!pbx.includes('GoogleService-Info.plist in Resources')) {
    const buildSection = pbx.match(/\/\* Begin PBXBuildFile section \*\/[\s\S]*?\/\* End PBXBuildFile section \*\//);
    const refSection = pbx.match(/\/\* Begin PBXFileReference section \*\/[\s\S]*?\/\* End PBXFileReference section \*\//);
    if (!buildSection || !refSection) throw new Error('Xcode file/build sections are missing');

    pbx = pbx.replace(
      buildSection[0],
      buildSection[0].replace(
        '/* End PBXBuildFile section */',
        '  ' + buildFile + ' /* GoogleService-Info.plist in Resources */ = {isa = PBXBuildFile; fileRef = ' +
          fileRef + ' /* GoogleService-Info.plist */; };\n/* End PBXBuildFile section */',
      ),
    );
    pbx = pbx.replace(
      refSection[0],
      refSection[0].replace(
        '/* End PBXFileReference section */',
        '  ' + fileRef + ' /* GoogleService-Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = "GoogleService-Info.plist"; sourceTree = "<group>"; };\n' +
          '  ' + entitlementRef + ' /* Runner.entitlements */ = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = Runner.entitlements; sourceTree = "<group>"; };\n' +
          '/* End PBXFileReference section */',
      ),
    );

    const runnerGroup = /([A-F0-9]{24} \/\* Runner \*\/ = \{\s*isa = PBXGroup;\s*children = \()([\s\S]*?)(\s*\);\s*path = Runner;)/;
    if (!runnerGroup.test(pbx)) throw new Error('Xcode Runner group not found');
    pbx = pbx.replace(
      runnerGroup,
      '$1\n                ' + fileRef + ' /* GoogleService-Info.plist */,\n                ' +
        entitlementRef + ' /* Runner.entitlements */,$2$3',
    );

    // Resource phases are not ordered by target. Resolve Runner's phase below.
  }

  // Resolve the exact PBXResourcesBuildPhase referenced by the Runner target.
  const nativeTargetSection = pbx.match(/\/\* Begin PBXNativeTarget section \*\/([\s\S]*?)\/\* End PBXNativeTarget section \*\//);
  const resourcesSection = pbx.match(/\/\* Begin PBXResourcesBuildPhase section \*\/([\s\S]*?)\/\* End PBXResourcesBuildPhase section \*\//);
  if (!nativeTargetSection || !resourcesSection) {
    throw new Error('Xcode Runner target or resources phase section is missing');
  }
  const runnerTargetMatch = /([A-F0-9]{24}) \/\* Runner \*\/ = \{/.exec(nativeTargetSection[1]);
  if (!runnerTargetMatch) throw new Error('Xcode Runner native target was not found');

  function findPbxObject(section, objectId) {
    const marker = new RegExp('(^|\\n)\\s*' + objectId + '\\s*(?:\\/\\*[^\\n]*?\\*\\/)?\\s*=\\s*\\{');
    const match = marker.exec(section);
    if (!match) return null;
    const open = section.indexOf('{', match.index + match[0].length - 1);
    let depth = 0;
    for (let index = open; index < section.length; index += 1) {
      if (section[index] === '{') depth += 1;
      if (section[index] === '}') {
        depth -= 1;
        if (depth === 0) {
          return {
            start: match.index + match[1].length,
            end: index + 1,
            block: section.slice(match.index + match[1].length, index + 1),
          };
        }
      }
    }
    throw new Error('Malformed Xcode project object: ' + objectId);
  }

  const runnerTarget = findPbxObject(nativeTargetSection[1], runnerTargetMatch[1]);
  if (!runnerTarget || !runnerTarget.block.includes('isa = PBXNativeTarget;')) {
    throw new Error('Xcode Runner native target object is malformed');
  }
  const buildPhases = runnerTarget.block.match(/buildPhases = \(([\s\S]*?)\);/);
  if (!buildPhases) throw new Error('Xcode Runner target has no build phases');
  const phaseIds = [...buildPhases[1].matchAll(/([A-F0-9]{24})/g)].map((match) => match[1]);
  let runnerResources = null;
  for (const phaseId of phaseIds) {
    const candidate = findPbxObject(resourcesSection[1], phaseId);
    if (candidate?.block.includes('isa = PBXResourcesBuildPhase;')) {
      runnerResources = candidate;
      break;
    }
  }
  if (!runnerResources) throw new Error('Runner target does not reference a PBXResourcesBuildPhase');

  const resourceFiles = runnerResources.block.match(/(files = \()([\s\S]*?)(\s*\);)/);
  if (!resourceFiles) throw new Error('Runner PBXResourcesBuildPhase has no files list');
  if (!resourceFiles[2].includes(buildFile)) {
    const updatedResourceBlock = runnerResources.block.replace(
      resourceFiles[0],
      resourceFiles[1] + '\n                ' + buildFile +
        ' /* GoogleService-Info.plist in Resources */,' + resourceFiles[2] + resourceFiles[3],
    );
    const resourcesStart = pbx.indexOf('/* Begin PBXResourcesBuildPhase section */') +
      '/* Begin PBXResourcesBuildPhase section */'.length;
    const absoluteStart = resourcesStart + runnerResources.start;
    const absoluteEnd = resourcesStart + runnerResources.end;
    pbx = pbx.slice(0, absoluteStart) + updatedResourceBlock + pbx.slice(absoluteEnd);
  }

  if (!fs.existsSync(entitlements)) {
    fs.writeFileSync(
      entitlements,
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
      '<plist version="1.0"><dict><key>aps-environment</key><string>$(APS_ENVIRONMENT)</string></dict></plist>\n',
    );
  }

  // Locate each XCBuildConfiguration object by its ISA marker. This avoids
  // depending on Xcode's generated UUID comments or indentation.
  const insertions = [];
  let targetConfigs = 0;
  let cursor = 0;
  let isaIndex;
  while ((isaIndex = pbx.indexOf('isa = XCBuildConfiguration;', cursor)) >= 0) {
    const objectOpen = pbx.lastIndexOf('{', isaIndex);
    if (objectOpen < 0) throw new Error('Xcode build configuration object has no opening brace');
    let depth = 0;
    let objectClose = -1;
    for (let index = objectOpen; index < pbx.length; index++) {
      if (pbx[index] === '{') depth++;
      if (pbx[index] === '}') {
        depth--;
        if (depth === 0) {
          objectClose = index;
          break;
        }
      }
    }
    if (objectClose < 0) throw new Error('Malformed Xcode build configuration object');
    const block = pbx.slice(objectOpen, objectClose + 1);
    cursor = objectClose + 1;
    const nameMatch = block.match(/name\s*=\s*(Debug|Release|Profile);/);
    if (!nameMatch ||
        !/PRODUCT_BUNDLE_IDENTIFIER\s*=\s*"?com\.inone\.app"?;/.test(block)) {
      continue;
    }

    const settingsStart = block.indexOf('buildSettings = {');
    if (settingsStart < 0) throw new Error('Runner build settings dictionary is missing');
    const settingsOpen = block.indexOf('{', settingsStart);
    let settingsDepth = 0;
    let settingsClose = -1;
    for (let index = settingsOpen; index < block.length; index++) {
      if (block[index] === '{') settingsDepth++;
      if (block[index] === '}') {
        settingsDepth--;
        if (settingsDepth === 0) {
          settingsClose = index;
          break;
        }
      }
    }
    if (settingsClose < 0) throw new Error('Malformed Runner build settings dictionary');
    const settings = block.slice(settingsOpen + 1, settingsClose);
    const configName = nameMatch[1];
    const aps = configName === 'Release' ? 'production' : 'development';
    let additions = '';
    if (!settings.includes('CODE_SIGN_ENTITLEMENTS')) {
      additions += '\n                CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;';
    }
    if (!settings.includes('APS_ENVIRONMENT')) {
      additions += '\n                APS_ENVIRONMENT = ' + aps + ';';
    }
    if (additions) insertions.push({ index: objectOpen + settingsClose, text: additions });
    targetConfigs++;
  }
  for (const insertion of insertions.sort((left, right) => right.index - left.index)) {
    pbx = pbx.slice(0, insertion.index) + insertion.text + pbx.slice(insertion.index);
  }
  if (targetConfigs !== 3) {
    throw new Error('Expected 3 Runner build configurations for com.inone.app, found ' + targetConfigs);
  }
  fs.writeFileSync(project, pbx);

  let plist = fs.readFileSync(info, 'utf8');
  const backgroundKey = '<key>UIBackgroundModes</key>';
  const backgroundStart = plist.indexOf(backgroundKey);
  if (backgroundStart >= 0) {
    const arrayStart = plist.indexOf('<array>', backgroundStart);
    const arrayEnd = plist.indexOf('</array>', arrayStart);
    if (arrayStart < 0 || arrayEnd < 0) throw new Error('Malformed UIBackgroundModes array');
    let modes = plist.slice(arrayStart + '<array>'.length, arrayEnd);
    if (!modes.includes('<string>fetch</string>')) modes += '\n\t\t<string>fetch</string>';
    if (!modes.includes('<string>remote-notification</string>')) {
      modes += '\n\t\t<string>remote-notification</string>';
    }
    plist = plist.slice(0, arrayStart) + '<array>' + modes + '</array>' +
      plist.slice(arrayEnd + '</array>'.length);
  } else {
    plist = plist.replace(
      '</dict>',
      '\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>fetch</string>\n\t\t<string>remote-notification</string>\n\t</array>\n</dict>',
    );
  }
  plist = ensurePlistBoolean(plist, 'FirebaseMessagingInstallationIdEnabled', true);
  plist = ensurePlistBoolean(plist, 'FirebaseMessagingAutoInitEnabled', false);
  fs.writeFileSync(info, plist);

  const verified = fs.readFileSync(project, 'utf8');
  const verifiedPlist = fs.readFileSync(info, 'utf8');
  if (!verified.includes('GoogleService-Info.plist in Resources') ||
      !verified.includes('CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;') ||
      !fs.readFileSync(entitlements, 'utf8').includes('aps-environment') ||
      !verifiedPlist.includes('<key>FirebaseMessagingInstallationIdEnabled</key>') ||
      !verifiedPlist.includes('<key>FirebaseMessagingAutoInitEnabled</key>') ||
      !verifiedPlist.includes('<string>fetch</string>') ||
      !verifiedPlist.includes('<string>remote-notification</string>')) {
    throw new Error('iOS Firebase FID/auto-init/APNs configuration is incomplete');
  }
}

if (platforms.includes('android')) configureAndroid();
if (platforms.includes('ios')) configureIos();
console.log('Configured Firebase native runtime wiring for ' + platforms.join(', '));
