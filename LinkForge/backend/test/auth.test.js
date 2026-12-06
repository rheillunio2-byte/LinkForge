import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHandlers } from '../src/app.js';
import { createRouter } from '../src/router.js';
import { MemoryStore } from '../src/store/memory.js';
import { signSession, verifySession } from '../src/auth.js';

const SECRET = 's'.repeat(40);
const KEY = 'k'.repeat(32);
const ENV = { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'csec', SESSION_SECRET: SECRET, ERROR_WEBHOOK_URL: 'https://hooks.example/x' };

async function boot(env, fetchImpl) {
  const server = http.createServer(createRouter(createHandlers({ store: new MemoryStore(), env, fetchImpl })));
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  return { base, close: () => server.close() };
}
const cookiesOf = (res) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

test('session tokens are signed, expiring and tamper-proof', () => {
  const t = signSession({ sub: 7, login: 'octo' }, SECRET);
  assert.equal(verifySession(t, SECRET).login, 'octo');
  assert.equal(verifySession(t, 'x'.repeat(40)), null);
  assert.equal(verifySession(t.slice(0, -2) + 'zz', SECRET), null);
  assert.equal(verifySession(t, SECRET, Date.now() + 31 * 86_400_000), null);
  assert.equal(verifySession('garbage', SECRET), null);
});

test('sign-in is reported as unconfigured without env vars', async () => {
  const s = await boot({}, fetch);
  const body = await (await fetch(`${s.base}/api/auth/session`)).json();
  assert.deepEqual(body, { configured: false, user: null });
  const r = await fetch(`${s.base}/api/auth/github`, { redirect: 'manual' });
  assert.match(r.headers.get('location'), /auth=unavailable/);
  s.close();
});

test('GitHub OAuth flow, link claiming and sign-out', async () => {
  const calls = [];
  const fakeGithub = async (url, init) => {
    calls.push(String(url));
    if (String(url).includes('access_token')) return { ok: true, json: async () => ({ access_token: 'tok' }) };
    if (String(url).includes('api.github.com/user')) return { ok: true, json: async () => ({ id: 42, login: 'octo', name: 'Octo Cat' }) };
    return { ok: true, json: async () => ({}) };
  };
  const s = await boot(ENV, fakeGithub);
  const h = { 'x-linkforge-owner': KEY, 'content-type': 'application/json' };

  // a link created anonymously with the browser key
  await fetch(`${s.base}/api/links`, { method: 'POST', headers: h, body: JSON.stringify({ url: 'https://example.com', alias: 'pre-signin' }) });

  const start = await fetch(`${s.base}/api/auth/github`, { redirect: 'manual' });
  const authUrl = new URL(start.headers.get('location'));
  assert.equal(authUrl.hostname, 'github.com');
  const state = authUrl.searchParams.get('state');
  const stateCookie = cookiesOf(start);

  // wrong state is rejected
  const bad = await fetch(`${s.base}/api/auth/callback?code=c&state=nope`, { redirect: 'manual', headers: { cookie: stateCookie } });
  assert.match(bad.headers.get('location'), /auth=failed/);

  const cb = await fetch(`${s.base}/api/auth/callback?code=c&state=${state}`, { redirect: 'manual', headers: { cookie: stateCookie } });
  assert.match(cb.headers.get('location'), /auth=ok/);
  const session = cb.headers.getSetCookie().find((c) => c.startsWith('lf_session=')).split(';')[0];
  assert.match(cb.headers.getSetCookie().join('\n'), /HttpOnly/);

  const me = await (await fetch(`${s.base}/api/auth/session`, { headers: { cookie: session } })).json();
  assert.equal(me.user.login, 'octo');

  // signed in: the old browser links are not visible until claimed
  const before = await (await fetch(`${s.base}/api/links`, { headers: { ...h, cookie: session } })).json();
  assert.equal(before.links.length, 0);
  const claim = await (await fetch(`${s.base}/api/auth/claim`, { method: 'POST', headers: { ...h, cookie: session } })).json();
  assert.equal(claim.moved, 1);
  const after = await (await fetch(`${s.base}/api/links`, { headers: { ...h, cookie: session } })).json();
  assert.equal(after.links[0].alias, 'pre-signin');

  // claiming needs a session
  assert.equal((await fetch(`${s.base}/api/auth/claim`, { method: 'POST', headers: h })).status, 401);

  const out = await fetch(`${s.base}/api/auth/logout`, { method: 'POST', headers: { cookie: session } });
  assert.match(out.headers.getSetCookie()[0], /Max-Age=0/);
  s.close();
});

test('client error reports are validated, logged and forwarded to the webhook', async () => {
  const forwarded = [];
  const s = await boot(ENV, async (url, init) => { forwarded.push({ url, body: JSON.parse(init.body) }); return { ok: true }; });
  const origError = console.error; const logged = []; console.error = (...a) => logged.push(a.join(' '));
  const post = (body) => fetch(`${s.base}/api/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ message: 'boom'.repeat(500), kind: 'error', page: '#/qr' })).status, 200);
  console.error = origError;
  assert.equal(forwarded.length, 1);
  assert.equal(forwarded[0].url, 'https://hooks.example/x');
  assert.ok(forwarded[0].body.text.includes('LinkForge error'));
  assert.ok(logged[0].includes('[client-error]'));
  assert.ok(JSON.parse(logged[0].split('[client-error] ')[1]).message.length <= 400);
  s.close();
});
