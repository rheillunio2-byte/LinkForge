import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHandlers } from '../src/app.js';
import { createRouter } from '../src/router.js';
import { MemoryStore } from '../src/store/memory.js';
import { RedisStore } from '../src/store/redis.js';
import { hashPassword, verifyPassword } from '../src/password.js';
import { aliasError, parseExpiry, validDestination } from '../src/validate.js';

const KEY_A = 'a'.repeat(32);
const KEY_B = 'b'.repeat(32);
let server, base;

before(async () => {
  server = http.createServer(createRouter(createHandlers({ store: new MemoryStore(), env: {} })));
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const call = (path, { key = KEY_A, method = 'GET', body, form, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    redirect: 'manual',
    headers: { ...(key ? { 'x-linkforge-owner': key } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers },
    body: body ? JSON.stringify(body) : form ? new URLSearchParams(form).toString() : undefined,
  });

test('validation helpers', () => {
  assert.equal(validDestination('https://example.com/x?y=1'), true);
  assert.equal(validDestination('javascript:alert(1)'), false);
  assert.equal(validDestination('https://user:pw@example.com'), false);
  assert.equal(validDestination('not a url'), false);
  assert.equal(aliasError('ok-alias_1'), null);
  assert.ok(aliasError('a'));
  assert.ok(aliasError('api'));
  assert.ok(parseExpiry('2000-01-01').error);
  assert.ok(parseExpiry(new Date(Date.now() + 86_400_000).toISOString()).value);
  assert.equal(parseExpiry('').value, null);
});

test('password hashing round-trips and rejects wrong passwords', async () => {
  const h = await hashPassword('secret-123');
  assert.equal(await verifyPassword('secret-123', h), true);
  assert.equal(await verifyPassword('nope', h), false);
  assert.equal(await verifyPassword('x', 'garbage'), false);
});

test('health reports storage mode', async () => {
  const body = await (await call('/api/health', { key: null })).json();
  assert.equal(body.ok, true);
  assert.equal(body.storage, 'memory');
});

test('requires a workspace key', async () => {
  assert.equal((await call('/api/links', { key: null })).status, 401);
  assert.equal((await call('/api/links', { key: 'short' })).status, 401);
});

test('create → list → redirect → count → delete', async () => {
  const create = await call('/api/links', { method: 'POST', body: { url: 'https://example.com/page', alias: 'my-link' } });
  assert.equal(create.status, 201);
  const { link } = await create.json();
  assert.equal(link.alias, 'my-link');
  assert.match(link.shortUrl, /\/my-link$/);
  assert.equal('passwordHash' in link, false);

  const hit = await call('/my-link', { key: null });
  assert.equal(hit.status, 302);
  assert.equal(hit.headers.get('location'), 'https://example.com/page');

  const { links } = await (await call('/api/links')).json();
  assert.equal(links.length, 1);
  assert.equal(links[0].clicks, 1);

  assert.equal((await call(`/api/links/${link.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await call('/my-link', { key: null })).status, 404);
});

test('duplicate alias → 409, bad input → 400', async () => {
  await call('/api/links', { method: 'POST', body: { url: 'https://example.com', alias: 'dupe-1' } });
  assert.equal((await call('/api/links', { method: 'POST', body: { url: 'https://example.com', alias: 'dupe-1' } })).status, 409);
  assert.equal((await call('/api/links', { method: 'POST', body: { url: 'ftp://example.com' } })).status, 400);
  assert.equal((await call('/api/links', { method: 'POST', body: { url: 'https://example.com', alias: 'api' } })).status, 400);
  assert.equal((await call('/api/links', { method: 'POST', body: { url: 'https://example.com', password: '123' } })).status, 400);
  assert.equal((await call('/api/links', { method: 'POST', body: { url: 'https://example.com', expiresAt: '2001-01-01' } })).status, 400);
});

test('owners cannot see or delete each other’s links', async () => {
  const { link } = await (await call('/api/links', { method: 'POST', body: { url: 'https://example.com/a', alias: 'owned-by-a' } })).json();
  const listB = await (await call('/api/links', { key: KEY_B })).json();
  assert.equal(listB.links.some((l) => l.alias === 'owned-by-a'), false);
  assert.equal((await call(`/api/links/${link.id}`, { key: KEY_B, method: 'DELETE' })).status, 404);
});

test('password-protected links require the right password', async () => {
  await call('/api/links', { method: 'POST', body: { url: 'https://example.com/secret', alias: 'locked-1', password: 'hunter22' } });
  const prompt = await call('/locked-1', { key: null });
  assert.equal(prompt.status, 200);
  assert.match(await prompt.text(), /type="password"/);
  const bad = await call('/api/unlock', { key: null, method: 'POST', form: { alias: 'locked-1', password: 'wrong' } });
  assert.equal(bad.status, 401);
  const good = await call('/api/unlock', { key: null, method: 'POST', form: { alias: 'locked-1', password: 'hunter22' } });
  assert.equal(good.status, 303);
  assert.equal(good.headers.get('location'), 'https://example.com/secret');
});

test('expired links return 410', async () => {
  const store = new MemoryStore();
  await store.create({ id: 'x1', alias: 'old-link', url: 'https://example.com', expiresAt: new Date(Date.now() - 1000).toISOString(), createdAt: new Date().toISOString() });
  const s = http.createServer(createRouter(createHandlers({ store, env: {} })));
  await new Promise((r) => s.listen(0, r));
  const res = await fetch(`http://localhost:${s.address().port}/old-link`, { redirect: 'manual' });
  s.close();
  assert.equal(res.status, 410);
});

test('Redis store speaks the Upstash REST protocol', async () => {
  const kv = new Map();
  const sets = new Map();
  const run = ([cmd, ...a]) => {
    switch (cmd) {
      case 'SET': if (a[2] === 'NX' && kv.has(a[0])) return null; if (a[2] === 'XX' && !kv.has(a[0])) return null; kv.set(a[0], a[1]); return 'OK';
      case 'HINCRBY': { const h = kv.get(a[0]) || {}; h[a[1]] = (h[a[1]] || 0) + a[2]; kv.set(a[0], h); return h[a[1]]; }
      case 'HGETALL': return Object.entries(kv.get(a[0]) || {}).flat();
      case 'GET': return kv.get(a[0]) ?? null;
      case 'DEL': return kv.delete(a[0]) ? 1 : 0;
      case 'INCR': kv.set(a[0], String(Number(kv.get(a[0]) || 0) + 1)); return Number(kv.get(a[0]));
      case 'EXPIRE': return 1;
      case 'SADD': (sets.get(a[0]) || sets.set(a[0], new Set()).get(a[0])).add(a[1]); return 1;
      case 'SREM': sets.get(a[0])?.delete(a[1]); return 1;
      case 'SMEMBERS': return [...(sets.get(a[0]) || [])];
      default: throw new Error(`unsupported ${cmd}`);
    }
  };
  const fakeFetch = async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer tok');
    const body = JSON.parse(init.body);
    const out = url.endsWith('/pipeline') ? body.map((c) => ({ result: run(c) })) : { result: run(body) };
    return { ok: true, json: async () => out };
  };
  const store = new RedisStore({ url: 'https://kv.example', token: 'tok', fetchImpl: fakeFetch });
  const link = { id: 'i1', alias: 'redis-1', url: 'https://example.com', createdAt: new Date().toISOString(), ownerHash: 'o1', clicks: 0 };
  assert.equal(await store.create(link), true);
  assert.equal(await store.create(link), false);
  await store.recordClick(link);
  await store.recordClick(link);
  const [row] = await store.listByOwner('o1');
  assert.equal(row.clicks, 2);
  assert.equal(row.daily[new Date().toISOString().slice(0, 10)], 2);
  assert.equal((await store.update(row, { url: 'https://example.org' })).url, 'https://example.org');
  assert.equal((await store.listByOwner('o1'))[0].url, 'https://example.org');
  assert.equal(await store.hit('k', 2, 60), true);
  assert.equal(await store.hit('k', 2, 60), true);
  assert.equal(await store.hit('k', 2, 60), false);
  assert.equal(await store.remove(link), true);
  assert.equal((await store.listByOwner('o1')).length, 0);
});

test('activity counts today’s clicks and links can be edited', async () => {
  const { link } = await (await call('/api/links', { method: 'POST', body: { url: 'https://example.com/old', alias: 'edit-me', password: 'abcdef1' } })).json();
  assert.equal(link.passwordProtected, true);
  await call('/edit-me', { key: null }); // password page: not counted
  await call('/api/unlock', { key: null, method: 'POST', form: { alias: 'edit-me', password: 'abcdef1' } });

  const patch = (body, key = KEY_A) => call(`/api/links/${link.id}`, { key, method: 'PATCH', body });
  const bad = await patch({ url: 'javascript:1' });
  assert.equal(bad.status, 400);
  assert.equal((await patch({ url: 'https://example.com/new' }, KEY_B)).status, 404);
  const ok = await (await patch({ url: 'https://example.com/new', removePassword: true, expiresAt: new Date(Date.now() + 86_400_000).toISOString() })).json();
  assert.equal(ok.link.url, 'https://example.com/new');
  assert.equal(ok.link.passwordProtected, false);
  assert.ok(ok.link.expiresAt);
  assert.equal(ok.link.activity.length, 7);
  assert.equal(ok.link.activity[6], 1);

  assert.equal((await call('/edit-me', { key: null })).headers.get('location'), 'https://example.com/new');
  const cleared = await (await patch({ expiresAt: null })).json();
  assert.equal(cleared.link.expiresAt, null);
});
