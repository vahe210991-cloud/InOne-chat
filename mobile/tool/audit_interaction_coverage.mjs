#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const registryPath = path.join(root, 'interaction_coverage', 'screen-registry.json');
const registry = JSON.parse(await readFile(registryPath, 'utf8'));
const enforce = process.argv.includes('--enforce');
const callbackPattern = /\b(?:onPressed|onTap|onChanged|onSelected|onLongPress|onSubmitted|onBack|onMenu|onSearch|onOpenChat|onTab|onDecision|onDone|onResend|onProvider|onAttach|onDownloadAttachment|onCall|onMore|onAdd|onRetry|onEdit|onSwitchWorkspace|onToggleTheme|onEditAvatar|onSettings|onOpenMyContactCard|onOpenContactCardSettings|onAddMember|onRemoveMember|onDownload|onUpload|onPick|onOpen|onNew|onDecide)\s*:/g;

const verification = {
  engineNpmTest: process.env.ENGINE_NPM_TEST_OUTCOME ?? 'not_run',
  flutterAnalyze: process.env.FLUTTER_ANALYZE_OUTCOME ?? 'not_run',
  flutterTest: process.env.FLUTTER_TEST_OUTCOME ?? 'not_run'
};
const executionPassed = Object.values(verification).every(value => value === 'success');
const executionFailed = Object.values(verification).some(value => value === 'failure');

async function verifyNamedTest(action, issues) {
  if (!action.testFile || !action.testName) {
    issues.push(action.id + ': executable behavior test mapping is missing');
    return false;
  }
  try {
    const testSource = await readFile(path.join(root, action.testFile), 'utf8');
    if (!testSource.includes(action.testName)) {
      issues.push(action.id + ': named behavior test not found in ' + action.testFile);
      return false;
    }
    return true;
  } catch {
    issues.push(action.id + ': test file ' + action.testFile + ' is missing');
    return false;
  }
}

const results = [];
const seenScreenIds = new Set();
for (const screen of registry.screens) {
  const issues = [];
  if (screen.screenId) {
    if (seenScreenIds.has(screen.screenId)) issues.push('Duplicate screen ID: ' + screen.screenId);
    seenScreenIds.add(screen.screenId);
  }

  if (!screen.file) {
    const status = screen.required ? 'BLOCKED' : 'OUT_OF_BETA1_SCOPE';
    results.push({
      screenId: screen.screenId ?? null,
      sourceId: screen.sourceId ?? null,
      file: null,
      scope: screen.scope,
      required: screen.required,
      contractStatus: screen.contractStatus ?? null,
      integrationStatus: screen.integrationStatus ?? null,
      status,
      discovered: 0,
      mapped: 0,
      blocked: 0,
      excluded: 0,
      uncovered: 0,
      actions: [],
      issues: [...issues, screen.integrationReason ?? screen.contractReason ?? 'No active Flutter source file is registered for this contract-only entry']
    });
    continue;
  }

  let source;
  try {
    source = await readFile(path.join(root, screen.file), 'utf8');
  } catch {
    results.push({
      screenId: screen.screenId ?? null,
      sourceId: screen.sourceId ?? null,
      file: screen.file,
      scope: screen.scope,
      required: screen.required,
      contractStatus: screen.contractStatus ?? null,
      integrationStatus: screen.integrationStatus ?? null,
      status: 'MISSING_SOURCE',
      discovered: 0,
      mapped: 0,
      blocked: 0,
      excluded: 0,
      uncovered: 0,
      actions: [],
      issues: [...issues, 'Screen source file is missing']
    });
    continue;
  }

  const lines = source.split(/\r?\n/);
  const discovered = [];
  for (let index = 0; index < lines.length; index++) {
    const matches = [...lines[index].matchAll(callbackPattern)];
    for (const match of matches) {
      // A literal null callback is a disabled/non-interactive control, not an available action.
      const callbackValue = lines[index].slice(match.index + match[0].length);
      if (/^\\s*null\\b/.test(callbackValue)) continue;
      discovered.push({
        line: index + 1,
        callback: match[0].replace(/\s*:/, ''),
        source: lines[index].trim(),
        occurrence: match.index
      });
    }
  }

  const testedCallbacks = new Set();
  const blockedCallbacks = new Set();
  const excludedCallbacks = new Set();

  for (const action of screen.actions ?? []) {
    const matches = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.includes(action.sourcePattern));
    if (matches.length !== 1) {
      issues.push(action.id + ': sourcePattern matched ' + matches.length + ' lines (expected exactly one)');
      continue;
    }

    const { line, index } = matches[0];
    const sourceCallbacks = [...action.sourcePattern.matchAll(callbackPattern)];
    if (sourceCallbacks.length !== 1) {
      issues.push(action.id + ': sourcePattern must identify exactly one callback property');
      continue;
    }

    const callback = sourceCallbacks[0][0].replace(/\s*:/, '');
    const lineCallbacks = [...line.matchAll(callbackPattern)];
    if (!lineCallbacks.some(match => match[0].replace(/\s*:/, '') === callback)) {
      issues.push(action.id + ': callback ' + callback + ' not found on matched source line');
      continue;
    }

    const callbackOffset = line.indexOf(action.sourcePattern) + sourceCallbacks[0].index;
    const key = index + ':' + callbackOffset;
    if (testedCallbacks.has(key) || blockedCallbacks.has(key) || excludedCallbacks.has(key)) {
      issues.push(action.id + ': callback occurrence is mapped more than once');
      continue;
    }

    if (!action.expectedBehavior?.trim()) {
      issues.push(action.id + ': expected behavior/disposition is missing');
      continue;
    }

    const disposition = action.disposition ?? 'tested';
    if (disposition === 'not_wired' || disposition === 'inactive') {
      if (!action.reason?.trim()) {
        issues.push(action.id + ': explicit not-wired/inactive reason is missing');
        continue;
      }
      excludedCallbacks.add(key);
      if (action.testFile || action.testName) await verifyNamedTest(action, issues);
      continue;
    }

    if (disposition === 'blocked' || disposition === 'blocked_route') {
      if (!action.reason?.trim()) {
        issues.push(action.id + ': explicit blocker reason is missing');
        continue;
      }
      blockedCallbacks.add(key);
      await verifyNamedTest(action, issues);
      continue;
    }

    if (disposition !== 'tested') {
      issues.push(action.id + ': unknown disposition ' + disposition);
      continue;
    }

    if (await verifyNamedTest(action, issues)) testedCallbacks.add(key);
  }

  const uncovered = discovered.filter(item => {
    const key = (item.line - 1) + ':' + item.occurrence;
    return !testedCallbacks.has(key) && !blockedCallbacks.has(key) && !excludedCallbacks.has(key);
  });
  const blockedActions = discovered.filter(item => blockedCallbacks.has((item.line - 1) + ':' + item.occurrence));
  const excludedActions = discovered.filter(item => excludedCallbacks.has((item.line - 1) + ':' + item.occurrence));
  const integrationBlocked = Boolean(
    (screen.integrationStatus && String(screen.integrationStatus).startsWith('BLOCKED')) ||
    screen.contractStatus === 'BLOCKED'
  );

  if (screen.required && discovered.length === 0 && !integrationBlocked) {
    issues.push('No actionable callbacks discovered; explicit review/waiver is required');
  }
  if (integrationBlocked) {
    const blocker = screen.integrationReason ?? screen.contractReason ?? 'Screen/API contract is marked BLOCKED';
    issues.push('Screen integration/contract blocker: ' + blocker);
  }
  if (screen.required) {
    issues.push(...blockedActions.map(item => 'Blocked ' + item.callback + ' at line ' + item.line));
    issues.push(...uncovered.map(item => 'Unmapped ' + item.callback + ' at line ' + item.line + ': ' + item.source));
  }

  let status;
  if (!screen.required) {
    status = 'OUT_OF_BETA1_SCOPE';
  } else if (integrationBlocked || blockedActions.length > 0) {
    status = 'BLOCKED';
  } else if (uncovered.length > 0 || issues.length > 0 || discovered.length === 0) {
    status = 'INCOMPLETE';
  } else if (executionFailed) {
    status = 'TESTS_FAILED';
  } else if (!executionPassed) {
    status = 'MAPPED_NOT_EXECUTED';
  } else {
    status = excludedActions.length > 0 ? 'COVERED_WITH_EXCLUSIONS' : 'COVERED';
  }

  results.push({
    screenId: screen.screenId ?? null,
    sourceId: screen.sourceId ?? null,
    file: screen.file,
    scope: screen.scope,
    required: screen.required,
    contractStatus: screen.contractStatus ?? null,
    integrationStatus: screen.integrationStatus ?? null,
    status,
    discovered: discovered.length,
    mapped: testedCallbacks.size,
    blocked: blockedActions.length,
    excluded: excludedActions.length,
    uncovered: uncovered.length,
    actions: discovered.map(item => {
      const key = (item.line - 1) + ':' + item.occurrence;
      return {
        ...item,
        disposition: testedCallbacks.has(key) ? 'TESTED' :
          blockedCallbacks.has(key) ? 'BLOCKED' :
          excludedCallbacks.has(key) ? 'EXCLUDED' : 'UNMAPPED'
      };
    }),
    issues
  });
}

const required = results.filter(item => item.required);
const totals = {
  registryEntries: registry.screens.length,
  requiredScreens: required.length,
  coveredScreens: required.filter(item => item.status === 'COVERED').length,
  mappedButNotExecutedScreens: required.filter(item => item.status === 'MAPPED_NOT_EXECUTED').length,
  blockedScreens: required.filter(item => item.status === 'BLOCKED').length,
  failedTestScreens: required.filter(item => item.status === 'TESTS_FAILED').length,
  incompleteScreens: required.filter(item => item.status !== 'COVERED').length,
  discoveredActions: required.reduce((sum, item) => sum + item.discovered, 0),
  mappedActions: required.reduce((sum, item) => sum + item.mapped, 0),
  blockedActions: required.reduce((sum, item) => sum + item.blocked, 0),
  excludedActions: required.reduce((sum, item) => sum + item.excluded, 0),
  uncoveredActions: required.reduce((sum, item) => sum + item.uncovered, 0)
};
const coverageComplete = totals.incompleteScreens === 0 && totals.uncoveredActions === 0;
const auditErrorMarkers = [
  'Duplicate screen ID:',
  ': sourcePattern matched',
  ': sourcePattern must identify',
  ': callback ',
  ': callback occurrence is mapped more than once',
  ': expected behavior/disposition is missing',
  ': explicit not-wired/inactive reason is missing',
  ': explicit blocker reason is missing',
  ': executable behavior test mapping is missing',
  ': named behavior test not found',
  ': test file ',
  ': unknown disposition ',
  'Unmapped ',
  'No actionable callbacks discovered',
  'Screen source file is missing'
];
const auditErrors = results.flatMap(item => item.issues.filter(issue =>
  auditErrorMarkers.some(marker => issue.includes(marker))
));
totals.auditErrors = auditErrors.length;
const auditGate = auditErrors.length === 0 && executionPassed ? 'PASS' : 'FAIL';
const report = {
  schemaVersion: 4,
  generatedAt: new Date().toISOString(),
  baseSha: registry.baseSha,
  status: coverageComplete && executionPassed ? 'PASS' : 'INCOMPLETE',
  auditGate,
  auditErrors,
  verification,
  totals,
  screens: results
};
const markdown = [
  '# Mobile interaction coverage',
  '',
  '**Coverage status:** ' + report.status,
  '**CI audit gate:** ' + report.auditGate,
  '**Required screens:** ' + totals.coveredScreens + '/' + totals.requiredScreens + ' fully covered, ' + totals.blockedScreens + ' blocked, ' + totals.incompleteScreens + ' not accepted',
  '**Actions:** ' + totals.mappedActions + '/' + totals.discoveredActions + ' mapped to named behavior tests; ' + totals.blockedActions + ' blocked; ' + totals.excludedActions + ' not wired/inactive; ' + totals.uncoveredActions + ' unmapped',
  '**CI checks:** Engine npm test = ' + verification.engineNpmTest + '; Flutter analyze = ' + verification.flutterAnalyze + '; Flutter test = ' + verification.flutterTest,
  '',
  '| Screen | Scope | Status | Mapped / discovered | Blocked | Not wired | Unmapped |',
  '|---|---|---|---:|---:|---:|---:|',
  ...results.map(item => '| ' + (item.screenId ?? item.sourceId ?? 'UNMAPPED') + ' | ' + item.scope + ' | ' + item.status + ' | ' + item.mapped + '/' + item.discovered + ' | ' + item.blocked + ' | ' + item.excluded + ' | ' + item.uncovered + ' |'),
  '',
  '## Blocked, incomplete and invalid mappings',
  '',
  ...results.filter(item => item.required && item.status !== 'COVERED').flatMap(item => [
    '### ' + (item.screenId ?? item.sourceId ?? 'UNMAPPED') + ' · ' + (item.file ?? 'No active Flutter source'),
    ...item.issues.map(issue => '- ' + issue)
  ]),
  '',
  'A screen is fully covered only when every active required callback has an explicit expected behavior, a named Flutter behavior test, and successful execution of Flutter analyze/test plus Engine B npm test. Not-wired, inactive, blocked, blocked-route, missing-source and API-only entries never count as fully covered. The CI audit gate can pass when registry integrity and all test suites pass even while the coverage status remains INCOMPLETE; this accepts the automation system without falsely accepting unfinished screens.'
].join('\n');

await mkdir(path.join(root, 'build'), { recursive: true });
await writeFile(path.join(root, 'build', 'interaction-coverage-report.json'), JSON.stringify(report, null, 2) + '\n');
await writeFile(path.join(root, 'build', 'interaction-coverage-report.md'), markdown + '\n');
if (process.env.GITHUB_STEP_SUMMARY) {
  await writeFile(process.env.GITHUB_STEP_SUMMARY, markdown + '\n', { flag: 'a' });
}
console.log(markdown);
console.log('JSON report: build/interaction-coverage-report.json');
if (enforce && report.auditGate !== 'PASS') {
  console.error('Interaction audit gate failed: invalid mappings or required CI checks did not pass. Coverage may remain INCOMPLETE for explicitly reported product blockers.');
  process.exitCode = 1;
}
