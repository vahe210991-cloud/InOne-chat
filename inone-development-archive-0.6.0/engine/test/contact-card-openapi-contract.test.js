import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const contract = readFileSync(
  new URL('../../../../development/contact-card/contact-cards.openapi.yaml', import.meta.url),
  'utf8',
);

test('public share resolve explicitly overrides global bearer security', () => {
  const match = contract.match(
    /  \/contact-cards\/resolve:\n    post:\n([\s\S]*?)(?=\n  \/contact-cards\/subjects\/)/,
  );
  assert.ok(match, 'resolve operation exists');
  assert.match(match[1], /^      security: \[\]$/m);
  assert.doesNotMatch(match[1], /^\s*'401':/m);
  assert.match(match[1], /token is accepted only in the JSON body/);
});

test('all reusable error responses declare Cache-Control no-store', () => {
  const names = ['BadRequest', 'Unauthorized', 'Forbidden', 'Unavailable', 'NotConfigured', 'Conflict', 'Unprocessable', 'RateLimited', 'UnavailableRateLimit'];
  const responses = contract.split(/^    [A-Z][A-Za-z]+:\n/m).slice(1);
  for (const name of names) {
    const start = contract.indexOf(`    ${name}:\n`);
    assert.notEqual(start, -1, `response ${name} exists`);
    const next = contract.indexOf('\n    ', start + 5);
    const block = contract.slice(start, next === -1 ? undefined : next);
    assert.match(block, /Cache-Control: \{ \$ref: '#\/components\/headers\/NoStore' \}/, `${name} must be non-cacheable`);
  }
  assert.ok(responses.length >= names.length);
});

test('successful operations explicitly declare non-cacheable responses', () => {
  for (const status of ["'200':", "'201':", "'204':"]) {
    assert.ok(contract.includes(status), `response ${status} exists`);
  }
  const successHeaders = (contract.match(/headers: \{ Cache-Control: \{ \$ref: '#\/components\/headers\/NoStore' \} \}/g) ?? []).length;
  assert.ok(successHeaders >= 6, 'each successful operation has Cache-Control no-store');
});
