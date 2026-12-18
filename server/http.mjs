const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Touchline/1.0';

const cache = new Map();
const inflight = new Map();
const MAX_CACHE_ENTRIES = 1600;

export function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return undefined;
  return hit.data;
}

export function cacheSet(key, data, ttlMs) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { data, expires: Date.now() + ttlMs });
}

/**
 * Cache a value with stale-on-error fallback and in-flight de-duplication.
 */
export async function withCache(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() < hit.expires) return hit.data;
  if (inflight.has(key)) return inflight.get(key);

  const task = (async () => {
    try {
      const data = await fn();
      cacheSet(key, data, ttlMs);
      return data;
    } catch (error) {
      if (hit) return hit.data;
      throw error;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, task);
  return task;
}

async function rawFetch(url, { timeout = 12000, as = 'json', userAgent } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': userAgent || UA,
        Accept: as === 'text' ? '*/*' : 'application/json, text/plain, */*',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      const error = new Error(`Upstream request failed (${response.status})`);
      error.status = response.status;
      throw error;
    }
    return as === 'text' ? await response.text() : await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export function getJson(url, { ttl = 60000, timeout = 12000, key } = {}) {
  const cacheKey = key || `json:${url}`;
  return withCache(cacheKey, ttl, () => rawFetch(url, { timeout, as: 'json' }));
}

export function getText(url, { ttl = 300000, timeout = 12000, key, userAgent } = {}) {
  const cacheKey = key || `text:${url}`;
  return withCache(cacheKey, ttl, () => rawFetch(url, { timeout, as: 'text', userAgent }));
}

/**
 * Map with a concurrency limit. Errors resolve to null so one bad upstream
 * call cannot take down a whole page.
 */
export async function pMap(items, limit, fn) {
  const results = new Array(items.length).fill(null);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try {
        results[index] = await fn(items[index], index);
      } catch {
        results[index] = null;
      }
    }
  };
  const count = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: count }, worker));
  return results;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
