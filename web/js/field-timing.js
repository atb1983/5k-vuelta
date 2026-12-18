export function parseTimeInput(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const seconds = Number(raw);
    return Number.isFinite(seconds) && seconds <= 24 * 3600 ? seconds : null;
  }
  const parts = raw.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((part) => (/^\d+$/.test(part.trim()) ? Number(part) : NaN));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [minutes, seconds] = nums;
    if (seconds >= 60) return null;
    return minutes * 60 + seconds;
  }
  const [hours, minutes, seconds] = nums;
  if (minutes >= 60 || seconds >= 60) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

export function arrivalSplitSeconds(timeSeconds, previousTimeSeconds) {
  const total = Math.max(0, Number(timeSeconds) || 0);
  const previous = Math.max(0, Number(previousTimeSeconds) || 0);
  return Math.max(0, total - previous);
}

export function linkArrivalToRunner(finishers, runnerId, tokenCode = '') {
  const list = Array.isArray(finishers) ? finishers.slice() : [];
  const cleanId = String(runnerId || '').trim();
  if (!cleanId) return { finishers: list, assigned: null };
  const index = list.findIndex((f) => f && !String(f.runnerId || '').trim() && !f.noQr);
  if (index === -1) return { finishers: list, assigned: null };
  const target = {
    ...list[index],
    runnerId: cleanId,
    tokenCode: String(tokenCode || list[index].tokenCode || ''),
    isUnknown: false,
    noQr: false,
  };
  list[index] = target;
  return {
    finishers: list,
    assigned: {
      position: target.position,
      timeSeconds: target.timeSeconds,
      splitSeconds: arrivalSplitSeconds(target.timeSeconds, list[index - 1]?.timeSeconds),
    },
  };
}
