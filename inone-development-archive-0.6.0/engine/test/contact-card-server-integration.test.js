import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';

const PEPPER = 'contact-card-server-test-pepper-0123456789';

test('canonical HTTP server routes public Contact Card resolve through trusted socket metadata', async (t) => {
  const app = createServer({
    pinPepper: PEPPER,
    publicUrl: 'https://cards.inone.example',
    contactCardPool: {
      async query() {
        throw new Error('malformed public token must not reach PostgreSQL');
      },
    },
    contactCardEnabled: true,
  });

  await new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve) => app.server.close(resolve)));

  const address = app.server.address();
  assert.ok(address && typeof address === 'object');
  const response = await fetch(`http://127.0.0.1:${address.port}/contact-cards/resolve`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: 'invalid-token' }),
  });

  assert.equal(response.status, 404);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(await response.json(), {
    statusCode: 404,
    error: 'CONTACT_CARD_UNAVAILABLE',
    message: 'Contact card unavailable',
  });
});
