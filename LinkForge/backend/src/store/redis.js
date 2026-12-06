// Upstash Redis (REST) store. Uses plain fetch, so it needs no dependency and works on Vercel's free tier.
const PREFIX = 'lf:';

export class RedisStore {
  constructor({ url, token, fetchImpl = fetch }) {
    this.url = url.replace(/\/$/, '');
    this.token = token;
    this.fetch = fetchImpl;
    this.kind = 'redis';
    this.persistent = true;
  }
  async #call(path, body) {
    const res = await this.fetch(`${this.url}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Redis request failed (${res.status})`);
    return res.json();
  }
  async #cmd(...args) {
    const out = await this.#call('', args);
    if (out.error) throw new Error(out.error);
    return out.result;
  }
  async #pipe(commands) {
    if (!commands.length) return [];
    const out = await this.#call('/pipeline', commands);
    return out.map((r) => {
      if (r.error) throw new Error(r.error);
      return r.result;
    });
  }
  #parse(raw) {
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  async listByOwner(ownerHash) {
    const aliases = (await this.#cmd('SMEMBERS', `${PREFIX}owner:${ownerHash}`)) || [];
    if (!aliases.length) return [];
    const rows = await this.#pipe(
      aliases.flatMap((a) => [['GET', `${PREFIX}link:${a}`], ['GET', `${PREFIX}clicks:${a}`], ['GET', `${PREFIX}last:${a}`], ['HGETALL', `${PREFIX}daily:${a}`]]),
    );
    const links = [];
    for (let i = 0; i < aliases.length; i++) {
      const link = this.#parse(rows[i * 4]);
      if (!link) continue;
      const flat = rows[i * 4 + 3] || [];
      const daily = {};
      for (let j = 0; j < flat.length; j += 2) daily[flat[j]] = Number(flat[j + 1]);
      links.push({ ...link, clicks: Number(rows[i * 4 + 1] || 0), lastClickedAt: rows[i * 4 + 2] || null, daily });
    }
    return links.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async get(alias) {
    return this.#parse(await this.#cmd('GET', `${PREFIX}link:${alias}`));
  }
  async create(link) {
    const { clicks, lastClickedAt, ...record } = link;
    const ok = await this.#cmd('SET', `${PREFIX}link:${link.alias}`, JSON.stringify(record), 'NX');
    if (ok !== 'OK') return false;
    if (link.ownerHash) await this.#cmd('SADD', `${PREFIX}owner:${link.ownerHash}`, link.alias);
    return true;
  }
  async remove(link) {
    const cmds = [
      ['DEL', `${PREFIX}link:${link.alias}`],
      ['DEL', `${PREFIX}clicks:${link.alias}`],
      ['DEL', `${PREFIX}last:${link.alias}`],
      ['DEL', `${PREFIX}daily:${link.alias}`],
    ];
    if (link.ownerHash) cmds.push(['SREM', `${PREFIX}owner:${link.ownerHash}`, link.alias]);
    const [deleted] = await this.#pipe(cmds);
    return deleted > 0;
  }
  async recordClick(link) {
    const now = new Date().toISOString();
    const daily = `${PREFIX}daily:${link.alias}`;
    await this.#pipe([
      ['INCR', `${PREFIX}clicks:${link.alias}`],
      ['SET', `${PREFIX}last:${link.alias}`, now],
      ['HINCRBY', daily, now.slice(0, 10), 1],
      ['EXPIRE', daily, 40 * 86400],
    ]);
  }
  async update(link, patch) {
    const { clicks, lastClickedAt, daily, ...record } = { ...link, ...patch };
    const ok = await this.#cmd('SET', `${PREFIX}link:${link.alias}`, JSON.stringify(record), 'XX');
    return ok === 'OK' ? { ...link, ...patch } : null;
  }
  async reassign(fromHash, toHash) {
    const aliases = (await this.#cmd('SMEMBERS', `${PREFIX}owner:${fromHash}`)) || [];
    let moved = 0;
    for (const alias of aliases) {
      const link = await this.get(alias);
      if (!link) continue;
      await this.#cmd('SET', `${PREFIX}link:${alias}`, JSON.stringify({ ...link, ownerHash: toHash }), 'XX');
      await this.#pipe([['SADD', `${PREFIX}owner:${toHash}`, alias], ['SREM', `${PREFIX}owner:${fromHash}`, alias]]);
      moved++;
    }
    return moved;
  }
  async hit(key, limit, windowSec) {
    const [count] = await this.#pipe([['INCR', `${PREFIX}rl:${key}`], ['EXPIRE', `${PREFIX}rl:${key}`, windowSec, 'NX']]);
    return count <= limit;
  }
}
