import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const good = { name: 'Ana', email: 'ana@example.com', phone: '', people: '2', tour: 'Zagora', category: 'Lujo', dates: '', message: 'Hola', lang: 'es', website: '', elapsed: 9000 };
const env = { RESEND_API_KEY: 'k', CONTACT_TO: 'info@example.com', CONTACT_FROM: 'Site <info@example.com>' };
const post = (data, e = env, origin = 'https://site.test') => worker.fetch(new Request('https://site.test/api/contact', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(data) }), e, {});
const capture = (t, status = () => 200) => {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (_, o) => { sent.push(JSON.parse(o.body)); return new Response('{}', { status: status(sent.length) }); });
  t.mock.method(console, 'error', () => {});
  return sent;
};

test('sends the request and a confirmation', async (t) => {
  const sent = capture(t);
  const r = await post(good);
  assert.deepEqual([r.status, await r.json()], [200, { ok: true }]);
  assert.deepEqual(sent.map((m) => m.to[0]), ['info@example.com', 'ana@example.com']);
  assert.equal(sent[0].reply_to, 'ana@example.com');
  assert.match(sent[0].text, /Hola/);
  assert.doesNotMatch(sent[1].text, /Lujo/);
});
test('drops robots silently', async (t) => {
  const sent = capture(t);
  assert.equal((await post({ ...good, website: 'x' })).status, 200);
  assert.equal((await post({ ...good, elapsed: 10 })).status, 200);
  assert.equal(sent.length, 0);
});
test('refuses bad input, other sites and a missing key', async (t) => {
  const sent = capture(t);
  assert.equal((await post({ ...good, email: 'nope' })).status, 400);
  assert.equal((await post({ ...good, email: 'a@b.com,c@d.com' })).status, 400);
  assert.equal((await post(null)).status, 400);
  assert.equal((await post(good, env, 'https://evil.test')).status, 403);
  assert.equal((await post(good, { ...env, RESEND_API_KEY: '' })).status, 503);
  assert.equal((await post(good, { ...env, CONTACT_LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  assert.equal(sent.length, 0);
});
test('reports a failed email, but not a failed confirmation', async (t) => {
  capture(t, () => 500);
  assert.equal((await post(good)).status, 502);
  t.mock.restoreAll();
  capture(t, (n) => (n === 1 ? 200 : 500));
  assert.equal((await post(good)).status, 200);
});
test('rating stays off until its keys are set', async () => {
  const r = await worker.fetch(new Request('https://site.test/api/google-rating'), {}, {});
  assert.deepEqual(await r.json(), { ok: false });
});
