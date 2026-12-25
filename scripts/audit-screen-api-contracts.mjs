#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const interaction = JSON.parse(read('mobile/interaction_coverage/screen-registry.json'));
const approved = JSON.parse(read('mobile/lib/approved_ui/approved_screen_registry.json'));
const apiContracts = read('mobile/API-CONTRACTS-BETA-1.md');

const seenScreens = new Set();
const seenActions = new Set();
const testSources = new Map();
const rows = [];
let actionCount = 0;
let mappedActionCount = 0;
let apiContractScreenCount = 0;

for (const screen of interaction.screens) {
  if (!screen.screenId || seenScreens.has(screen.screenId)) {
    throw new Error(`Missing or duplicate interaction screen ID: ${screen.screenId ?? '<empty>'}`);
  }
  seenScreens.add(screen.screenId);

  const apiOnly = screen.scope === 'api_only';
  if (apiOnly) {
    if (screen.file !== null || (screen.actions ?? []).length !== 0 || !screen.apiContractId) {
      throw new Error(`API-only screen ${screen.screenId} must have no Flutter source/actions and must reference an API contract`);
    }
  } else {
    if (!screen.file?.startsWith('lib/')) {
      throw new Error(`Screen ${screen.screenId} does not reference a mobile/lib source file`);
    }
    read(`mobile/${screen.file}`);
  }
  const sourcePath = screen.file ? `mobile/${screen.file}` : null;

  if (screen.apiContractId) {
    apiContractScreenCount += 1;
    const escapedId = screen.apiContractId.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    if (!new RegExp(`^\\|\\s*${escapedId}\\s*\\|`, 'mu').test(apiContracts)) {
      throw new Error(`Screen ${screen.screenId} references missing API contract ${screen.apiContractId}`);
    }
  }

  const actions = [];
  for (const action of screen.actions ?? []) {
    actionCount += 1;
    if (!action.id || seenActions.has(action.id)) {
      throw new Error(`Missing or duplicate action ID on ${screen.screenId}: ${action.id ?? '<empty>'}`);
    }
    seenActions.add(action.id);

    if (!action.sourcePattern || !action.expectedBehavior || !action.testFile || !action.testName) {
      throw new Error(`Incomplete action contract: ${action.id}`);
    }
    if (!action.testFile.startsWith('test/')) {
      throw new Error(`Action ${action.id} has a test outside the mobile/test tree`);
    }
    if (!testSources.has(action.testFile)) {
      testSources.set(action.testFile, read(`mobile/${action.testFile}`));
    }
    const testSource = testSources.get(action.testFile);
    const mapped = testSource.includes(action.testName);
    if (mapped) mappedActionCount += 1;
    actions.push({
      actionId: action.id,
      testFile: `mobile/${action.testFile}`,
      testName: action.testName,
      executableTestReference: mapped,
    });
  }

  if (screen.required && !apiOnly && actions.length === 0) {
    throw new Error(`Required UI screen ${screen.screenId} has no registered actions`);
  }
  rows.push({
    screenId: screen.screenId,
    source: sourcePath,
    required: screen.required === true,
    apiContractId: screen.apiContractId ?? null,
    actions,
  });
}

if (!Array.isArray(approved.screens) || approved.screens.length !== approved.approved_public_screen_classes) {
  throw new Error('Approved screen registry count does not match its declared public screen count');
}

const report = {
  generatedAt: new Date().toISOString(),
  sourceSha: process.env.INONE_SOURCE_SHA ?? 'UNSPECIFIED_LOCAL_CHECKOUT',
  interactionRegistry: 'mobile/interaction_coverage/screen-registry.json',
  approvedRegistry: 'mobile/lib/approved_ui/approved_screen_registry.json',
  apiContractSource: 'mobile/API-CONTRACTS-BETA-1.md',
  screenCount: rows.length,
  requiredScreenCount: rows.filter((row) => row.required).length,
  actionCount,
  mappedActionCount,
  unmappedActionCount: actionCount - mappedActionCount,
  apiContractScreenCount,
  approvedScreenCount: approved.screens.length,
  testFileCount: testSources.size,
  rows,
  limitations: [
    'An executableTestReference confirms that the named Flutter test exists in the referenced source file; the Flutter test runner must still execute it on this source SHA.',
    'An API contract ID confirms a screen-to-contract documentation reference; it does not prove that a live request reached the backend.',
    'Approved screen registry membership proves source inventory only, not host navigation, backend integration, device acceptance or production readiness.',
  ],
};
const output = JSON.stringify(report, null, 2) + '\n';
if (process.argv.includes('--write')) {
  writeFileSync(resolve(root, 'development/reports/generated-screen-api-inventory.json'), output);
}
process.stdout.write(output);
