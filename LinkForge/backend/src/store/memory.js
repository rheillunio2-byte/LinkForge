// In-memory store with optional JSON-file persistence (local development, original links.json format).
import fs from 'node:fs';
import path from 'node:path';

export class MemoryStore {
  constructor({ file = null } = {}) {
    this.file = file;
    this.kind = file ? 'file' : 'memory';
    this.persistent = !!file;
    this.links = [];
    this.legacyClicks = [];
    this.hits = new Map();
    if (file) this.#load();
  }
  #load() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      if (!fs.existsSync(this.file)) fs.writeFileSync(this.file, JSON.stringify({ links: [], clicks: [] }, null, 2));
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.links = Array.isArray(parsed.links) ? parsed.links : [];
      this.legacyClicks = Array.isArray(parsed.clicks) ? parsed.clicks : [];
    } catch {
      this.links = [];
    }
  }
  #save() {
    if (!this.file) return;
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ links: this.links, clicks: this.legacyClicks }, null, 2));
    fs.renameSync(tmp, this.file);
  }
  async listByOwner(ownerHash) {
    // Links created before owner keys existed (no ownerHash) stay visible so local data is never orphaned.
    return this.links
      .filter((l) => !l.ownerHash || l.ownerHash === ownerHash)
      .map((l) => ({ ...l }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async get(alias) {
    const l = this.links.find((x) => x.alias === alias);
    return l ? { ...l } : null;
  }
  async create(link) {
    if (this.links.some((l) => l.alias === link.alias)) return false;
    this.links.push({ clicks: 0, lastClickedAt: null, ...link });
    this.#save();
    return true;
  }
  async remove(link) {
    const before = this.links.length;
    this.links = this.links.filter((l) => l.alias !== link.alias);
    this.legacyClicks = this.legacyClicks.filter((c) => c.linkId !== link.id);
    if (this.links.length !== before) this.#save();
    return this.links.length !== before;
  }
  async recordClick(link) {
    const l = this.links.find((x) => x.alias === link.alias);
    if (!l) return;
    l.clicks = (l.clicks || 0) + 1;
    l.lastClickedAt = new Date().toISOString();
    const day = l.lastClickedAt.slice(0, 10);
    l.daily = { ...(l.daily || {}), [day]: ((l.daily || {})[day] || 0) + 1 };
    const keep = Object.keys(l.daily).sort().slice(-30); // bound growth: 30 days of buckets
    l.daily = Object.fromEntries(keep.map((k) => [k, l.daily[k]]));
    this.#save();
  }
  async update(link, patch) {
    const l = this.links.find((x) => x.alias === link.alias);
    if (!l) return null;
    Object.assign(l, patch);
    this.#save();
    return { ...l };
  }
  async reassign(fromHash, toHash) {
    let moved = 0;
    for (const l of this.links) if (l.ownerHash === fromHash) { l.ownerHash = toHash; moved++; }
    if (moved) this.#save();
    return moved;
  }
  async hit(key, limit, windowSec) {
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + windowSec * 1000 };
    entry.count += 1;
    this.hits.set(key, entry);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
    return entry.count <= limit;
  }
}
