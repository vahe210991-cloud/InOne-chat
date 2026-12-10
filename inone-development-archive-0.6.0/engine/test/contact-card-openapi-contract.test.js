import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const contract = readFileSync(
  new URL('../../../development/contact-card/contact-cards.openapi.yaml', import.meta.url),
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
    const block = contract.slice(start, start + 800);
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

test('owner settings and contact-method routes are part of the OpenAPI contract', () => {
  for (const path of [
    '/contact-cards/me/settings',
    '/contact-cards/me/methods',
    '/contact-cards/me/methods/{methodId}',
    '/contact-cards/organizations/{organizationId}/settings',
    '/contact-cards/organizations/{organizationId}/methods',
    '/contact-cards/organizations/{organizationId}/methods/{methodId}',
  ]) assert.ok(contract.includes(path), path + ' is documented');
  assert.match(contract, /shareDisplayName: \{ type: boolean, default: false \}/);
  assert.match(contract, /isPublished: \{ type: boolean, default: false \}/);
});

test('owner and organization contact-method listing operations are documented', () => {
  const personal = contract.match(/  \/contact-cards\/me\/methods:\n([\s\S]*?)(?=\n  \/contact-cards\/me\/methods\/\{methodId\}:)/);
  assert.ok(personal);
  assert.match(personal[1], /^    get:/m);
  const organization = contract.match(/  \/contact-cards\/organizations\/\{organizationId\}\/methods:\n([\s\S]*?)(?=\n  \/contact-cards\/organizations\/\{organizationId\}\/methods\/\{methodId\}:)/);
  assert.ok(organization);
  assert.match(organization[1], /^    get:/m);
});
