// Small in-memory TTL cache to avoid repeated MongoDB reads for public data.
// One process, one entry per key; callers invalidate after writes.

export function createTtlCache({ now = () => Date.now(), maxEntries = 500 } = {}) {
  const store = new Map();
  const inflight = new Map();

  function prune() {
    if (store.size <= maxEntries) return;
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }

  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.exp <= now()) {
        store.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value, ttlMs) {
      if (!(ttlMs > 0)) return;
      store.delete(key);
      store.set(key, { value, exp: now() + ttlMs });
      prune();
    },
    deletePrefix(prefix = '') {
      const p = String(prefix || '');
      for (const key of Array.from(store.keys())) {
        if (!p || key.startsWith(p)) store.delete(key);
      }
    },
    clear() {
      store.clear();
    },
    get size() {
      return store.size;
    },
    // Returns the cached value or runs `loader` once, deduplicating concurrent calls.
    async wrap(key, ttlMs, loader) {
      const cached = this.get(key);
      if (cached !== undefined) return cached;
      if (inflight.has(key)) return inflight.get(key);
      const pending = (async () => {
        const value = await loader();
        this.set(key, value, ttlMs);
        return value;
      })();
      inflight.set(key, pending);
      try {
        return await pending;
      } finally {
        inflight.delete(key);
      }
    },
  };
}

// Shared cache for public GET endpoints. Cleared after successful writes.
export const publicApiCache = createTtlCache();

export function invalidatePublicApiCache() {
  publicApiCache.clear();
}
