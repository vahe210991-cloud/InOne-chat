import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

test('screen inventory matches the active Flutter registries and executable action-test references', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const run = spawnSync(process.execPath, ['scripts/audit-screen-api-contracts.mjs'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });

  assert.equal(run.status, 0, run.stderr);
  const report = JSON.parse(run.stdout);

  assert.equal(report.screenCount, 41);
  assert.equal(report.requiredScreenCount, 41);
  assert.equal(report.actionCount, 181);
  assert.equal(report.mappedActionCount, 181);
  assert.equal(report.unmappedActionCount, 0);
  assert.equal(report.apiContractScreenCount, 33);
  assert.equal(report.approvedScreenCount, 92);
  assert.equal(report.testFileCount, 10);
  assert.ok(report.rows.some((row) => row.screenId === 'SC-01'));
  assert.ok(report.rows.some((row) => row.screenId === 'CH-02'));
  assert.ok(report.rows.some((row) => row.screenId === 'PR-01'));
  assert.ok(report.limitations.some((item) => item.includes('must still execute it')));
});
