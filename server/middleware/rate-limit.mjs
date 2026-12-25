const buckets = new Map();
let lastPrune = 0;
const PRUNE_INTERVAL_MS = 60_000;

function pruneExpired(now) {
  if (now - lastPrune < PRUNE_INTERVAL_MS) return;
  lastPrune = now;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}

export function resetSimpleRateLimits() {
  buckets.clear();
  lastPrune = 0;
}

function incrementMemory(key, windowMs, now) {
  pruneExpired(now);
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    const next = { count: 1, resetAt: now + windowMs };
    buckets.set(key, next);
    return next;
  }
  entry.count += 1;
  return entry;
}

function respondWithLimit(res, next, entry, max, now, windowMs, onLimited) {
  if (!entry || entry.count > max) {
    try { onLimited?.(); } catch {}
    const resetAt = entry?.resetAt || now + windowMs;
    res.setHeader('Retry-After', Math.max(1, Math.ceil((resetAt - now) / 1000)));
    return res.status(429).json({ ok: false, error: 'RATE_LIMITED' });
  }
  return next();
}

export function createSimpleRateLimit({ windowMs = 60_000, max = 30, keyPrefix = 'rl', store = null, onLimited = null, getKey = null } = {}) {
  return function rateLimit(req, res, next) {
    const now = Date.now();
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
    let subject = '';
    try { subject = typeof getKey === 'function' ? String(getKey(req) || '') : ''; } catch { subject = ''; }
    const key = `${keyPrefix}:${subject.slice(0, 128) || ip}`;
    if (!store) {
      return respondWithLimit(res, next, incrementMemory(key, windowMs, now), max, now, windowMs, onLimited);
    }
    Promise.resolve()
      .then(() => store.increment(key, { windowMs, now }))
      .then((entry) => respondWithLimit(res, next, entry, max, now, windowMs, onLimited))
      .catch(() => respondWithLimit(res, next, incrementMemory(key, windowMs, now), max, now, windowMs, onLimited));
  };
}
