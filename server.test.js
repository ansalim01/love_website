import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createApp } from './server.js';
import { validatePlan } from './date-plan.js';

function plan() {
  const future = new Date(Date.now() + 86400000 * 2);
  future.setUTCSeconds(0, 0);
  return { activity: 'Кино', venue: 'Москва, кинотеатр «Октябрь»', date: future.toISOString().slice(0, 10), time: future.toISOString().slice(11, 16), instant: future.toISOString(), timezone: 'UTC', note: 'Два места рядом ♡', requestId: randomUUID() };
}
async function serve(t, options) {
  const app = createApp(options);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => app.close(resolve)));
  const base = `http://127.0.0.1:${app.address().port}`;
  return { base, post: (body, headers = {}) => fetch(`${base}/api/invitations`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }) };
}
const env = { TELEGRAM_BOT_TOKEN: 'test-token', TELEGRAM_CHAT_ID: 'test-chat' };

test('validates future times, impossible dates, time zone mismatch and blank venues', () => {
  const data = plan();
  assert.equal(validatePlan(data), '');
  assert.match(validatePlan({ ...data, instant: '2000-01-01T10:00:00Z' }), /будущем/);
  assert.match(validatePlan({ ...data, date: '2030-02-30' }), /Проверь/);
  assert.match(validatePlan({ ...data, timezone: 'Europe/Moscow' }), /Проверь/);
  assert.match(validatePlan({ ...data, venue: '   ' }), /место/);
  assert.match(validatePlan({ ...data, timezone: 'invalid' }), /пояс/);
});

test('sends the entire plan and deduplicates concurrent and subsequent retries', async t => {
  let calls = 0;
  const { post } = await serve(t, { env, telegramFetch: async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.telegram.org/bottest-token/sendMessage');
    const message = JSON.parse(options.body);
    assert.equal(message.chat_id, 'test-chat');
    assert.match(message.text, /Кино/);
    assert.match(message.text, /Октябрь/);
    assert.match(message.text, /Часовой пояс: UTC/);
    assert.match(message.text, /Два места рядом/);
    return Response.json({ ok: true });
  } });
  const data = plan();
  const responses = await Promise.all([post(data), post(data)]);
  for (const response of responses) assert.deepEqual(await response.json(), { ok: true });
  assert.equal((await post(data)).status, 200);
  assert.equal(calls, 1);
  assert.equal((await post({ ...data, venue: 'Другое место' })).status, 409);
});

test('rejects invalid input and foreign origins before contacting Telegram', async t => {
  let calls = 0;
  const { post } = await serve(t, { env, telegramFetch: async () => { calls++; return Response.json({ ok: true }); } });
  assert.equal((await post({ ...plan(), venue: '' })).status, 400);
  assert.equal((await post(plan(), { Origin: 'https://example.com' })).status, 403);
  assert.equal(calls, 0);
});

test('reports configuration errors and only serves public files', async t => {
  const { base, post } = await serve(t, { env: {} });
  assert.equal((await post(plan())).status, 503);
  for (const path of ['/.env', '/.env.example', '/server.js', '/.git/config', '/package.json']) assert.equal((await fetch(base + path)).status, 404);
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /date-form/);
  assert.equal((await fetch(base + '/date-plan.js')).status, 200);
});

test('Telegram rejection is not reported as success and allows retry', async t => {
  let calls = 0;
  const { post } = await serve(t, { env, telegramFetch: async () => Response.json(++calls === 1 ? { ok: false } : { ok: true }) });
  const data = plan();
  assert.equal((await post(data)).status, 502);
  assert.equal((await post(data)).status, 200);
});

test('uncertain delivery is retained to avoid duplicate messages', async t => {
  let calls = 0;
  const { post } = await serve(t, { env, telegramFetch: async () => { calls++; throw new Error('timeout'); } });
  const data = plan();
  assert.equal((await post(data)).status, 504);
  assert.equal((await post(data)).status, 504);
  assert.equal(calls, 1);
});

test('limits repeated submissions', async t => {
  const { post } = await serve(t, { env, telegramFetch: async () => Response.json({ ok: true }) });
  for (let i = 0; i < 10; i++) assert.equal((await post(plan())).status, 200);
  assert.equal((await post(plan())).status, 429);
});
