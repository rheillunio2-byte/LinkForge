import { randomBytes, createHash } from 'node:crypto';
import { SESSION_COOKIE, STATE_COOKIE, authConfigured, cookie, getCookie, newState, signSession, verifySession } from './auth.js';
import { createStore } from './store/index.js';
import { hashPassword, verifyPassword } from './password.js';
import { aliasError, isExpired, parseExpiry, passwordError, validDestination, validOwnerKey } from './validate.js';
import { OWNER_HEADER, applyCors, getBaseUrl, getClientIp, getHeader, getParam, readBody, redirect, sendHtml, sendJson } from './http.js';
import { messagePage, passwordPage } from './pages.js';

const MAX_LINKS_PER_OWNER = 200;
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomId(length) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}
function lastSevenDays(daily = {}) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(Date.now() - (6 - i) * 86_400_000).toISOString().slice(0, 10);
    return daily[day] || 0;
  });
}
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/** Builds the API handlers around a store. Each handler takes plain Node (req, res). */
export function createHandlers({ store, env = process.env, fetchImpl = fetch }) {
  const safeLink = (row, req) => ({
    id: row.id,
    alias: row.alias,
    url: row.url,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    clicks: row.clicks || 0,
    lastClickedAt: row.lastClickedAt || null,
    activity: lastSevenDays(row.daily),
    passwordProtected: !!row.passwordHash,
    expired: isExpired(row),
    shortUrl: `${getBaseUrl(req, env)}/${row.alias}`,
  });

  const sessionOf = (req) => (authConfigured(env) ? verifySession(getCookie(req, SESSION_COOKIE), env.SESSION_SECRET) : null);
  const accountHash = (session) => sha256(`github:${session.sub}`);
  // The workspace-key header is always required (custom header ⇒ CORS preflight ⇒ no CSRF).
  // A signed-in session upgrades ownership from "this browser" to "this GitHub account".
  const ownerOf = (req) => {
    const key = getHeader(req, OWNER_HEADER);
    if (!validOwnerKey(key)) return null;
    const session = sessionOf(req);
    return session ? accountHash(session) : sha256(key);
  };
  const isSecure = (req) => getBaseUrl(req, env).startsWith('https');

  // Wraps a handler with CORS, error handling and a consistent JSON failure shape.
  const api = (fn) => async (req, res) => {
    try {
      if (applyCors(req, res, env)) return;
      await fn(req, res);
    } catch (error) {
      if (!error.status) console.error(error);
      sendJson(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong on our side. Please try again.' });
    }
  };

  const limited = async (res, key, limit, windowSec, message) => {
    if (await store.hit(key, limit, windowSec)) return false;
    sendJson(res, 429, { error: message });
    return true;
  };

  return {
    health: api(async (_req, res) => {
      sendJson(res, 200, { ok: true, service: 'LinkForge API', storage: store.kind, persistent: store.persistent });
    }),

    listLinks: api(async (req, res) => {
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });
      const owner = ownerOf(req);
      if (!owner) return sendJson(res, 401, { error: 'Missing or invalid workspace key.' });
      const links = (await store.listByOwner(owner)).slice(0, MAX_LINKS_PER_OWNER);
      sendJson(res, 200, { links: links.map((l) => safeLink(l, req)) });
    }),

    createLink: api(async (req, res) => {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
      const owner = ownerOf(req);
      if (!owner) return sendJson(res, 401, { error: 'Missing or invalid workspace key.' });
      if (await limited(res, `create:${getClientIp(req)}`, 30, 900, 'Too many links created. Please try again later.')) return;

      const { url, alias, expiresAt, password } = (await readBody(req)) || {};
      if (!validDestination(url)) return sendJson(res, 400, { error: 'Enter a valid http or https destination URL.' });
      if (alias) {
        const err = aliasError(alias);
        if (err) return sendJson(res, 400, { error: err });
      }
      const expiry = parseExpiry(expiresAt);
      if (expiry.error) return sendJson(res, 400, { error: expiry.error });
      if (password) {
        const err = passwordError(password);
        if (err) return sendJson(res, 400, { error: err });
      }
      if ((await store.listByOwner(owner)).length >= MAX_LINKS_PER_OWNER) {
        return sendJson(res, 400, { error: `You can keep up to ${MAX_LINKS_PER_OWNER} links. Delete one to create another.` });
      }

      const link = {
        id: randomId(12),
        alias: alias || randomId(7),
        url,
        passwordHash: password ? await hashPassword(password) : null,
        expiresAt: expiry.value,
        createdAt: new Date().toISOString(),
        ownerHash: owner,
        clicks: 0,
        lastClickedAt: null,
      };
      // Retry random aliases on collision; a custom alias that exists is a conflict.
      for (let attempt = 0; attempt < 5; attempt++) {
        if (await store.create(link)) return sendJson(res, 201, { link: safeLink(link, req) });
        if (alias) return sendJson(res, 409, { error: 'That alias is already in use. Try another one.' });
        link.alias = randomId(7);
      }
      sendJson(res, 500, { error: 'Unable to create this link.' });
    }),

    updateLink: api(async (req, res) => {
      if (req.method !== 'PATCH') return sendJson(res, 405, { error: 'Method not allowed.' });
      const owner = ownerOf(req);
      if (!owner) return sendJson(res, 401, { error: 'Missing or invalid workspace key.' });
      if (await limited(res, `edit:${getClientIp(req)}`, 60, 900, 'Too many changes. Please try again later.')) return;
      const link = (await store.listByOwner(owner)).find((l) => l.id === getParam(req, 'id'));
      if (!link) return sendJson(res, 404, { error: 'Link not found.' });

      const body = (await readBody(req)) || {};
      const patch = {};
      if (body.url !== undefined) {
        if (!validDestination(body.url)) return sendJson(res, 400, { error: 'Enter a valid http or https destination URL.' });
        patch.url = body.url;
      }
      if (body.expiresAt !== undefined) {
        const expiry = parseExpiry(body.expiresAt);
        if (expiry.error) return sendJson(res, 400, { error: expiry.error });
        patch.expiresAt = expiry.value;
      }
      if (body.removePassword === true) patch.passwordHash = null;
      else if (body.password) {
        const err = passwordError(body.password);
        if (err) return sendJson(res, 400, { error: err });
        patch.passwordHash = await hashPassword(body.password);
      }
      const updated = await store.update(link, patch);
      if (!updated) return sendJson(res, 404, { error: 'Link not found.' });
      sendJson(res, 200, { link: safeLink(updated, req) });
    }),

    deleteLink: api(async (req, res) => {
      if (req.method !== 'DELETE') return sendJson(res, 405, { error: 'Method not allowed.' });
      const owner = ownerOf(req);
      if (!owner) return sendJson(res, 401, { error: 'Missing or invalid workspace key.' });
      const id = getParam(req, 'id');
      const link = (await store.listByOwner(owner)).find((l) => l.id === id);
      if (!link || !(await store.remove(link))) return sendJson(res, 404, { error: 'Link not found.' });
      sendJson(res, 200, { ok: true });
    }),

    /** Client-side error reports. Logged (Vercel Logs) and optionally forwarded to a Slack/Discord-style webhook. */
    report: api(async (req, res) => {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
      if (await limited(res, `report:${getClientIp(req)}`, 20, 900, 'Too many reports.')) return;
      const b = (await readBody(req, 8 * 1024)) || {};
      const clip = (v, n) => String(v ?? '').slice(0, n);
      const entry = { kind: clip(b.kind, 20) || 'error', message: clip(b.message, 400), stack: clip(b.stack, 2000), page: clip(b.page, 300), ua: clip(getHeader(req, 'user-agent'), 200), at: new Date().toISOString() };
      if (!entry.message) return sendJson(res, 400, { error: 'Missing message.' });
      console.error('[client-error]', JSON.stringify(entry));
      if (env.ERROR_WEBHOOK_URL) {
        try {
          await fetchImpl(env.ERROR_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: `LinkForge ${entry.kind}: ${entry.message}\n${entry.page}`, text: `LinkForge ${entry.kind}: ${entry.message}\n${entry.page}` }) });
        } catch { /* monitoring must never break the app */ }
      }
      sendJson(res, 200, { ok: true });
    }),

    /** /api/auth/{session,github,callback,logout,claim} */
    auth: async (req, res) => {
      const action = getParam(req, 'action');
      const secure = isSecure(req);
      const back = (query = '') => redirect(res, 302, `/#/settings${query}`);
      try {
        if (action === 'session') {
          const session = sessionOf(req);
          return sendJson(res, 200, { configured: authConfigured(env), user: session ? { login: session.login, name: session.name } : null });
        }
        if (action === 'github') {
          if (!authConfigured(env)) return back('?auth=unavailable');
          const state = newState();
          res.setHeader('Set-Cookie', cookie(STATE_COOKIE, state, { secure, maxAgeSec: 600 }));
          const url = new URL('https://github.com/login/oauth/authorize');
          url.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${getBaseUrl(req, env)}/api/auth/callback`, state }).toString();
          return redirect(res, 302, url.toString());
        }
        if (action === 'callback') {
          const state = getParam(req, 'state');
          const code = getParam(req, 'code');
          const clear = cookie(STATE_COOKIE, '', { secure, maxAgeSec: 0 });
          if (!authConfigured(env) || !code || !state || state !== getCookie(req, STATE_COOKIE)) {
            res.setHeader('Set-Cookie', clear);
            return back('?auth=failed');
          }
          const tokenRes = await fetchImpl('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${getBaseUrl(req, env)}/api/auth/callback` }),
          });
          const { access_token: token } = await tokenRes.json();
          const userRes = token && (await fetchImpl('https://api.github.com/user', { headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'LinkForge', Accept: 'application/vnd.github+json' } }));
          const user = userRes && userRes.ok ? await userRes.json() : null;
          if (!user?.id) {
            res.setHeader('Set-Cookie', clear);
            return back('?auth=failed');
          }
          res.setHeader('Set-Cookie', [clear, cookie(SESSION_COOKIE, signSession({ sub: user.id, login: user.login, name: user.name }, env.SESSION_SECRET), { secure, maxAgeSec: 30 * 86400 })]);
          return back('?auth=ok');
        }
        if (action === 'logout') {
          if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
          res.setHeader('Set-Cookie', cookie(SESSION_COOKIE, '', { secure, maxAgeSec: 0 }));
          return sendJson(res, 200, { ok: true });
        }
        if (action === 'claim') {
          if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
          const session = sessionOf(req);
          const key = getHeader(req, OWNER_HEADER);
          if (!session) return sendJson(res, 401, { error: 'Sign in first.' });
          if (!validOwnerKey(key)) return sendJson(res, 401, { error: 'Missing or invalid workspace key.' });
          const moved = await store.reassign(sha256(key), accountHash(session));
          return sendJson(res, 200, { moved });
        }
        sendJson(res, 404, { error: 'Unknown auth route.' });
      } catch (error) {
        console.error(error);
        if (action === 'callback') return back('?auth=failed');
        sendJson(res, 500, { error: 'Something went wrong on our side. Please try again.' });
      }
    },

    /** GET /:alias → redirect, password prompt, expired or not-found page. */
    redirect: async (req, res) => {
      try {
        if (!['GET', 'HEAD'].includes(req.method)) return sendHtml(res, 405, messagePage('Method not allowed', 'This address only accepts normal page visits.'));
        let alias = getParam(req, 'alias');
        if (!alias) alias = decodeURIComponent(new URL(req.url, 'http://local').pathname.split('/').filter(Boolean).pop() || '');
        const row = aliasError(alias) ? null : await store.get(alias);
        if (!row) return sendHtml(res, 404, messagePage('Link not found', 'This LinkForge short link does not exist.'));
        if (isExpired(row)) return sendHtml(res, 410, messagePage('Link expired', 'This short link is no longer active.'));
        if (row.passwordHash) return sendHtml(res, 200, passwordPage(row.alias));
        if (req.method === 'GET') await store.recordClick(row);
        redirect(res, 302, row.url);
      } catch (error) {
        console.error(error);
        sendHtml(res, 500, messagePage('Something went wrong', 'We could not open this link. Please try again.'));
      }
    },

    /** POST /api/unlock (form post from the password page). */
    unlock: async (req, res) => {
      try {
        if (req.method !== 'POST') return sendHtml(res, 405, messagePage('Method not allowed', 'Open the short link to enter its password.'));
        const body = (await readBody(req, 2048)) || {};
        const alias = String(body.alias || '');
        if (await store.hit(`unlock:${getClientIp(req)}:${alias}`, 10, 900) === false) {
          return sendHtml(res, 429, messagePage('Too many attempts', 'Please wait a few minutes before trying again.'));
        }
        const row = aliasError(alias) ? null : await store.get(alias);
        if (!row || !row.passwordHash) return sendHtml(res, 404, messagePage('Link unavailable', 'This protected link could not be found.'));
        if (isExpired(row)) return sendHtml(res, 410, messagePage('Link expired', 'This short link is no longer active.'));
        if (!(await verifyPassword(String(body.password || ''), row.passwordHash))) {
          return sendHtml(res, 401, passwordPage(row.alias, 'Incorrect password. Please try again.'));
        }
        await store.recordClick(row);
        redirect(res, 303, row.url);
      } catch (error) {
        console.error(error);
        sendHtml(res, 500, messagePage('Something went wrong', 'We could not open this link. Please try again.'));
      }
    },
  };
}

let shared;
/** Lazily-created singleton used by the Vercel functions (reused across warm invocations). */
export function getHandlers() {
  if (!shared) shared = createHandlers({ store: createStore(process.env) });
  return shared;
}
