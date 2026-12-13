#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const registryPath = path.join(root, 'interaction_coverage', 'screen-registry.json');
const registry = JSON.parse(await readFile(registryPath, 'utf8'));
const enforce = process.argv.includes('--enforce');
const callbackPattern = /\b(?:onPressed|onTap|onChanged|onSelected|onLongPress|onSubmitted|onBack|onMenu|onSearch|onOpenChat|onTab|onDecision|onDone|onResend|onProvider|onAttach|onDownloadAttachment|onCall|onMore|onAdd|onRetry|onEdit|onSwitchWorkspace|onToggleTheme|onEditAvatar|onSettings|onOpenMyContactCard|onOpenContactCardSettings|onAddMember|onRemoveMember|onDownload|onUpload|onPick|onOpen|onNew|onDecide)\s*:/g;

const results = [];
const seenScreenIds = new Set();
for (const screen of registry.screens) {
  const absolute = path.join(root, screen.file);
  let source;
  try {
    source = await readFile(absolute, 'utf8');
  } catch {
    results.push({ screenId: screen.screenId, file: screen.file, scope: screen.scope, required: screen.required, status: 'MISSING_SOURCE', discovered: 0, covered: 0, uncovered: 0, issues: ['Screen source file is missing'] });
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
  if (seenScreenIds.has(screen.screenId)) issues.push(`Duplicate screen ID: ${screen.screenId}`);
  seenScreenIds.add(screen.screenId);
  const coveredCallbacks = new Set();
  for (const action of screen.actions ?? []) {
    const matches = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.includes(action.sourcePattern));
    if (matches.length !== 1) {
      issues.push(`${action.id}: sourcePattern matched ${matches.length} lines (expected exactly one)`);
      continue;
    }
    const { line, index } = matches[0];
    callbackPattern.lastIndex = 0;
    const sourceCallbacks = [...action.sourcePattern.matchAll(callbackPattern)];
    if (sourceCallbacks.length !== 1) {
      issues.push(`${action.id}: sourcePattern must identify exactly one callback property`);
      continue;
    }
    const callback = sourceCallbacks[0][0].replace(/\s*:/, '');
    callbackPattern.lastIndex = 0;
    if (![...line.matchAll(callbackPattern)].some(match => match[0].replace(/\s*:/, '') === callback)) {
      issues.push(`${action.id}: callback ${callback} not found on matched source line`);
      continue;
    }
    const callbackOffset = line.indexOf(action.sourcePattern) + sourceCallbacks[0].index;
    coveredCallbacks.add(`${index}:${callbackOffset}`);
    if (!action.expectedBehavior?.trim()) issues.push(`${action.id}: expected behavior is missing`);
    if (!action.testFile || !action.testName) {
      issues.push(`${action.id}: executable test mapping is missing`);
      continue;
    }
    try {
      const testSource = await readFile(path.join(root, action.testFile), 'utf8');
      if (!testSource.includes(action.testName)) issues.push(`${action.id}: named test not found in ${action.testFile}`);
    } catch {
      issues.push(`${action.id}: test file ${action.testFile} is missing`);
    }
  }

  const uncovered = discovered.filter(item => !coveredCallbacks.has(`${item.line - 1}:${item.occurrence}`));
  if (screen.required && discovered.length === 0) issues.push('No actionable callbacks discovered; explicit review/waiver is required');
  if (screen.required && screen.contractStatus === 'BLOCKED') issues.push(`Contract blocker: ${screen.contractBlocker ?? 'owner decision required'}`);
  const status = screen.contractStatus === 'BLOCKED' ? 'BLOCKED' : !screen.required ? 'OUT_OF_BETA1_SCOPE' :
    discovered.length > 0 && uncovered.length === 0 && issues.length === 0 ? 'COVERED' : 'INCOMPLETE';
  results.push({
    screenId: screen.screenId,
    file: screen.file,
    scope: screen.scope,
    required: screen.required,
    status,
    discovered: discovered.length,
    covered: discovered.length - uncovered.length,
    uncovered: uncovered.length,
    actions: discovered.map(item => ({ ...item, covered: coveredCallbacks.has(`${item.line - 1}:${item.occurrence}`) })),
    issues: [...issues, ...uncovered.map(item => `Unmapped ${item.callback} at line ${item.line}: ${item.source}`)]
  });
}

const required = results.filter(item => item.required);
const totals = {
  screens: registry.screens.length,
  requiredScreens: required.length,
  coveredScreens: required.filter(item => item.status === 'COVERED').length,
  discoveredActions: required.reduce((sum, item) => sum + item.discovered, 0),
  mappedActions: required.reduce((sum, item) => sum + item.covered, 0),
  uncoveredActions: required.reduce((sum, item) => sum + item.uncovered, 0),
  incompleteScreens: required.filter(item => item.status !== 'COVERED').length
};
const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  baseSha: registry.baseSha,
  status: totals.incompleteScreens === 0 && totals.uncoveredActions === 0 ? 'PASS' : 'INCOMPLETE',
  totals,
  screens: results
};
const markdown = [
  '# Mobile interaction coverage',
  '',
  `**Status:** ${report.status}`,
  `**Screens:** ${totals.coveredScreens}/${totals.requiredScreens} Beta 1.0 screens fully covered`,
  `**Actions:** ${totals.mappedActions}/${totals.discoveredActions} callback sites mapped to named behavior tests`,
  `**Uncovered actions:** ${totals.uncoveredActions}`,
  '',
  '| Screen | Scope | Status | Actions mapped / discovered |',
  '|---|---|---|---:|',
  ...results.map(item => `| ${item.screenId} | ${item.scope} | ${item.status} | ${item.covered}/${item.discovered} |`),
  '',
  '## Uncovered and invalid action mappings',
  '',
  ...results.filter(item => item.required && item.issues.length).flatMap(item => [
    `### ${item.screenId} · ${item.file}`,
    ...item.issues.map(issue => `- ${issue}`)
  ]),
  '',
  'A screen is COVERED only when every discovered callback has one explicit expected behavior and maps to an existing named Flutter behavior test. CI must execute those tests; source/button presence alone never counts.'
].join('\n');

await mkdir(path.join(root, 'build'), { recursive: true });
await writeFile(path.join(root, 'build', 'interaction-coverage-report.json'), JSON.stringify(report, null, 2) + '\n');
await writeFile(path.join(root, 'build', 'interaction-coverage-report.md'), markdown + '\n');
if (process.env.GITHUB_STEP_SUMMARY) {
  await writeFile(process.env.GITHUB_STEP_SUMMARY, markdown + '\n', { flag: 'a' });
}
console.log(markdown);
console.log(`JSON report: build/interaction-coverage-report.json`);
if (enforce && (totals.incompleteScreens > 0 || totals.uncoveredActions > 0)) {
  console.error('Interaction coverage gate failed: mandatory Beta 1.0 actions remain unverified.');
  process.exitCode = 1;
}
