import { randomBytes } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from '../src/server.js';

const apiPort = Number(process.env.INONE_AUTH_E2E_PORT ?? 8787);
const controlPort = Number(process.env.INONE_AUTH_E2E_CONTROL_PORT ?? 8788);
const controlToken = process.env.INONE_AUTH_E2E_CONTROL_TOKEN;
if (!controlToken || controlToken.length < 32) {
  throw new Error('INONE_AUTH_E2E_CONTROL_TOKEN must contain at least 32 characters');
}

const engine = createServer({
  defaultOrgAutoJoin: true,
  registrationMode: 'verified',
  requirePhone: false,
  pinPepper: randomBytes(32).toString('hex'),
  nodeEnv: 'test',
});
const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

const control = createHttpServer((req, res) => {
  if (req.method !== 'GET' || !req.url?.startsWith('/mailbox/code')) return send(res, 404, { error: 'not_found' });
  if (req.headers.authorization !== `Bearer ${controlToken}`) return send(res, 401, { error: 'unauthorized' });
  const url = new URL(req.url, 'http://127.0.0.1');
  const email = url.searchParams.get('email') ?? '';
  const templateId = url.searchParams.get('templateId') ?? '';
  if (!email || !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ||
      !['registration_code', 'recovery_code', 'recovery_completed'].includes(templateId)) {
    return send(res, 400, { error: 'invalid_request' });
  }
  const message = engine.mailbox(email).filter((item) => item.templateId === templateId).at(-1);
  if (!message) return send(res, 404, { error: 'code_not_found' });
  // Recovery-completed mail is localized (Armenian, Russian or English).
  // Extract the one-time numeric code without depending on translated wording.
  const match = message.text.match(/(?<!\d)(\d{6})(?!\d)/);
  if (!match) return send(res, 502, { error: 'code_unavailable' });
  return send(res, 200, { code: match[1] });
});

await new Promise((resolve) => engine.server.listen(apiPort, '0.0.0.0', resolve));
await new Promise((resolve) => control.listen(controlPort, '0.0.0.0', resolve));
process.stdout.write(`AUTH_E2E_READY api=${apiPort} control=${controlPort}\n`);

const close = async () => {
  await Promise.all([
    new Promise((resolve) => control.close(resolve)),
    new Promise((resolve) => engine.server.close(resolve)),
  ]);
};
process.once('SIGINT', () => void close().finally(() => process.exit(0)));
process.once('SIGTERM', () => void close().finally(() => process.exit(0)));
