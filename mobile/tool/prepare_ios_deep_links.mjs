import fs from 'node:fs';
import path from 'node:path';

const infoPlist = path.join(process.cwd(), 'ios', 'Runner', 'Info.plist');
if (!fs.existsSync(infoPlist)) {
  throw new Error(`Flutter iOS Info.plist was not generated: ${infoPlist}`);
}

let source = fs.readFileSync(infoPlist, 'utf8');
if (/<key>FlutterDeepLinkingEnabled<\/key>\s*<false\/>/.test(source)) {
  source = source.replace(
    /<key>FlutterDeepLinkingEnabled<\/key>\s*<false\/>/,
    '<key>FlutterDeepLinkingEnabled</key><true/>',
  );
} else if (!/<key>FlutterDeepLinkingEnabled<\/key>\s*<true\/>/.test(source)) {
  const rootClose = source.lastIndexOf('</dict>');
  if (rootClose < 0) throw new Error('Info.plist root dictionary is malformed');
  source = source.slice(0, rootClose)
    + '  <key>FlutterDeepLinkingEnabled</key>\n  <true/>\n'
    + source.slice(rootClose);
}
if (!source.includes('<key>CFBundleURLTypes</key>')) {
  const rootClose = source.lastIndexOf('</dict>');
  if (rootClose < 0) throw new Error('Info.plist root dictionary is malformed');
  const urlTypes = `  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLSchemes</key>
      <array>
        <string>inone</string>
      </array>
    </dict>
  </array>
`;
  source = source.slice(0, rootClose) + urlTypes + source.slice(rootClose);
} else if (!/<key>CFBundleURLSchemes<\/key>[\s\S]*?<string>inone<\/string>/.test(source)) {
  // Provider SDKs may have already added URL schemes (for example Google's
  // reversed client ID). Preserve them and append InOne's recovery scheme.
  const keyIndex = source.indexOf('<key>CFBundleURLTypes</key>');
  const arrayOpen = source.indexOf('<array>', keyIndex);
  if (arrayOpen < 0) throw new Error('Info.plist CFBundleURLTypes array is malformed');
  const arrayTags = /<\/?array>/g;
  arrayTags.lastIndex = arrayOpen;
  let depth = 0;
  let arrayClose = -1;
  for (let match = arrayTags.exec(source); match; match = arrayTags.exec(source)) {
    if (match[0] === '<array>') depth += 1;
    else depth -= 1;
    if (depth === 0) {
      arrayClose = match.index;
      break;
    }
  }
  if (arrayClose < 0) throw new Error('Info.plist CFBundleURLTypes array is not closed');
  const recoveryScheme = `    <dict>
      <key>CFBundleTypeRole</key>
      <string>Editor</string>
      <key>CFBundleURLSchemes</key>
      <array>
        <string>inone</string>
      </array>
    </dict>
`;
  source = source.slice(0, arrayClose) + recoveryScheme + source.slice(arrayClose);
}

fs.writeFileSync(infoPlist, source, 'utf8');
console.log('Configured the InOne recovery URL scheme for iOS.');
