#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const registryPath = path.join(root, 'interaction_coverage', 'screen-registry.json');
const registry = JSON.parse(await readFile(registryPath, 'utf8'));
const enforce = process.argv.includes('--enforce');
const callbackPattern = /\b(?:onPressed|onTap|onChanged|onSelected|onLongPress|onSubmitted|onBack|onMenu|onSearch|onOpenChat|onTab|onDecision|onDone|onResend|onProvider|onAttach|onDownloadAttachment|onCall|onMore|onAdd|onRetry|onEdit|onSwitchWorkspace|onToggleTheme|onEditAvatar|onSettings|onOpenMyContactCard|onOpenContactCardSettings|onAddMember|onRemoveMember|onDownload|onUpload|onPick|onOpen|onNew|onDecide)\s*:/g;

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
for (const screen of registry.screens) {
  if (!screen.file) {
    const status = screen.required ? 'BLOCKED' : 'OUT_OF_BETA1_SCOPE';
    results.push({
      screenId: screen.screenId,
      sourceId: screen.sourceId,
      file: null,
      scope: screen.scope,
      required: screen.required,
      integrationStatus: screen.integrationStatus ?? null,
      status,
      discovered: 0,
      mapped: 0,
      blocked: 0,
      excluded: 0,
      uncovered: 0,
      actions: [],
      issues: [screen.integrationReason ?? 'No Flutter source file is registered for this contract-only entry']
    });
    continue;
  }

  let source;
  try {
    source = await readFile(path.join(root, screen.file), 'utf8');
  } catch {
    results.push({
      screenId: screen.screenId,
      file: screen.file,
      scope: screen.scope,
      required: screen.required,
      integrationStatus: screen.integrationStatus ?? null,
      status: 'MISSING_SOURCE',
      discovered: 0,
      tested: 0,
      blocked: 0,
      excluded: 0,
      uncovered: 0,
      actions: [],
      issues: ['Screen source file is missing']
    });
    continue;
  }

  const lines = source.split(/\r?\n/);
  const discovered = [];
  for (let index = 0; index < lines.length; index++) {
    callbackPattern.lastIndex = 0;
    const matches = [...lines[index].matchAll(callbackPattern)];
    for (const match of matches) {
      discovered.push({
        line: index + 1,
        callback: match[0].replace(/\s*:/, ''),
        source: lines[index].trim(),
        occurrence: match.index
      });
    }
  }

  const issues = [];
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
    const lineHasCallback = [...line.matchAll(callbackPattern)]
      .some(match => match[0].replace(/\s*:/, '') === callback);
    if (!lineHasCallback) {
      issues.push(action.id + ': callback ' + callback + ' not found on matched source line');
      continue;
    }

    const key = index + ':' + callback;
    if (testedCallbacks.has(key) || blockedCallbacks.has(key) || excludedCallbacks.has(key)) {
      issues.push(action.id + ': callback is mapped more than once');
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
    const key = (item.line - 1) + ':' + item.callback;
    return !testedCallbacks.has(key) && !blockedCallbacks.has(key) && !excludedCallbacks.has(key);
  });
  const blockedActions = discovered.filter(item => blockedCallbacks.has((item.line - 1) + ':' + item.callback));
  const excludedActions = discovered.filter(item => excludedCallbacks.has((item.line - 1) + ':' + item.callback));
  const integrationBlocked = Boolean(screen.integrationStatus && String(screen.integrationStatus).startsWith('BLOCKED'));

  if (screen.required && discovered.length === 0 && !integrationBlocked) {
    issues.push('No actionable callbacks discovered; explicit review/waiver is required');
  }
  if (integrationBlocked && screen.integrationReason) {
    issues.push('Screen integration blocker: ' + screen.integrationReason);
  }
  if (screen.required && blockedActions.length > 0) {
    issues.push(...blockedActions.map(item => 'Blocked ' + item.callback + ' at line ' + item.line));
  }
  if (screen.required) {
    issues.push(...uncovered.map(item => 'Unmapped ' + item.callback + ' at line ' + item.line + ': ' + item.source));
  }

  let status;
  if (!screen.required) {
    status = 'OUT_OF_BETA1_SCOPE';
  } else if (integrationBlocked || blockedActions.length > 0) {
    status = 'BLOCKED';
  } else if (uncovered.length > 0 || issues.length > 0 || discovered.length === 0) {
    status = 'INCOMPLETE';
  } else {
    status = excludedActions.length > 0 ? 'COVERED_WITH_EXCLUSIONS' : 'COVERED';
  }

  results.push({
    screenId: screen.screenId,
    sourceId: screen.sourceId ?? null,
    file: screen.file,
    scope: screen.scope,
    required: screen.required,
    integrationStatus: screen.integrationStatus ?? null,
    status,
    discovered: discovered.length,
    mapped: testedCallbacks.size,
    blocked: blockedActions.length,
    excluded: excludedActions.length,
    uncovered: uncovered.length,
    actions: discovered.map(item => {
      const key = (item.line - 1) + ':' + item.callback;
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
  coveredScreens: required.filter(item => item.status === 'COVERED' || item.status === 'COVERED_WITH_EXCLUSIONS').length,
  blockedScreens: required.filter(item => item.status === 'BLOCKED').length,
  incompleteScreens: required.filter(item => item.status !== 'COVERED' && item.status !== 'COVERED_WITH_EXCLUSIONS').length,
  discoveredActions: required.reduce((sum, item) => sum + item.discovered, 0),
  mappedActions: required.reduce((sum, item) => sum + item.mapped, 0),
  blockedActions: required.reduce((sum, item) => sum + item.blocked, 0),
  excludedActions: required.reduce((sum, item) => sum + item.excluded, 0),
  uncoveredActions: required.reduce((sum, item) => sum + item.uncovered, 0)
};
const report = {
  schemaVersion: 2,
  generatedAt: new Date().toISOString(),
  baseSha: registry.baseSha,
  status: totals.incompleteScreens === 0 && totals.uncoveredActions === 0 ? 'PASS' : 'INCOMPLETE',
  totals,
  screens: results
};
const markdown = [
  '# Mobile interaction coverage',
  '',
  '**Status:** ' + report.status,
  '**Required screens:** ' + totals.coveredScreens + '/' + totals.requiredScreens + ' covered',
  '**Actions:** ' + totals.mappedActions + ' mapped to named behavior tests / ' + totals.discoveredActions + ' discovered',
  '**Blocked actions:** ' + totals.blockedActions,
  '**Explicitly not wired/inactive actions:** ' + totals.excludedActions,
  '**Unmapped actions:** ' + totals.uncoveredActions,
  '',
  '| Screen | Scope | Status | Mapped / discovered | Blocked | Excluded |',
  '|---|---|---|---:|---:|---:|',
  ...results.map(item => '| ' + (item.screenId ?? item.sourceId ?? 'UNMAPPED') + ' | ' + item.scope + ' | ' + item.status + ' | ' + item.mapped + '/' + item.discovered + ' | ' + item.blocked + ' | ' + item.excluded + ' |'),
  '',
  '## Blocked screens and actions',
  '',
  ...results.filter(item => item.required && (item.status === 'BLOCKED' || item.blocked > 0)).flatMap(item => [
    '### ' + (item.screenId ?? item.sourceId) + ' · ' + (item.file ?? 'no Flutter screen source'),
    ...item.issues.map(issue => '- ' + issue)
  ]),
  '',
  '## Unwired/inactive controls',
  '',
  ...results.filter(item => item.excluded > 0).flatMap(item => [
    '### ' + (item.screenId ?? item.sourceId) + ' · ' + item.file,
    ...item.actions.filter(action => action.disposition === 'EXCLUDED').map(action => '- ' + action.callback + ' at line ' + action.line + ': ' + action.source)
  ]),
  '',
  '## Uncovered and invalid action mappings',
  '',
  ...results.filter(item => item.required && item.issues.some(issue => issue.startsWith('Unmapped') || issue.includes('sourcePattern') || issue.includes('test'))).flatMap(item => [
    '### ' + (item.screenId ?? item.sourceId) + ' · ' + item.file,
    ...item.issues.filter(issue => issue.startsWith('Unmapped') || issue.includes('sourcePattern') || issue.includes('test')).map(issue => '- ' + issue)
  ]),
  '',
  'A screen is mapped only when every active required callback has an explicit expected behavior and an existing named Flutter behavior test. Flutter test execution is a separate mandatory CI result. Explicitly unwired optional callbacks are listed separately. Blocked host routes, unavailable APIs and absent approved screen sources remain blockers. CI must execute the tests; source/button presence alone never counts.'
].join('\n');

await mkdir(path.join(root, 'build'), { recursive: true });
await writeFile(path.join(root, 'build', 'interaction-coverage-report.json'), JSON.stringify(report, null, 2) + '\n');
await writeFile(path.join(root, 'build', 'interaction-coverage-report.md'), markdown + '\n');
if (process.env.GITHUB_STEP_SUMMARY) {
  await writeFile(process.env.GITHUB_STEP_SUMMARY, markdown + '\n', { flag: 'a' });
}
console.log(markdown);
console.log('JSON report: build/interaction-coverage-report.json');
if (enforce && report.status !== 'PASS') {
  console.error('Interaction coverage gate failed: required screens/actions remain blocked or uncovered.');
  process.exitCode = 1;
}
