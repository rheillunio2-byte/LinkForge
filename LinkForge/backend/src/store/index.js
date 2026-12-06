import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryStore } from './memory.js';
import { RedisStore } from './redis.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Picks a store from the environment:
 *  1. Upstash Redis REST (UPSTASH_REDIS_REST_* or the KV_REST_API_* names Vercel's integration injects) — persistent, free tier.
 *  2. DATA_FILE JSON file — persistent, local development only (Vercel's filesystem is read-only).
 *  3. In-memory — works anywhere but resets on cold starts.
 */
export function createStore(env = process.env, { useFileByDefault = false } = {}) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (url && token) return new RedisStore({ url, token });
  if (env.DATA_FILE) return new MemoryStore({ file: env.DATA_FILE });
  if (useFileByDefault) return new MemoryStore({ file: path.join(here, '../../data/links.json') });
  return new MemoryStore();
}
