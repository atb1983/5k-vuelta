const DEMO_TIMES_SECONDS = [1110, 1200, 1295, 1380, 1475, 1560, 1655, 1740];

export function buildSimulatedFinishers(count = DEMO_TIMES_SECONDS.length) {
  const total = Math.max(1, Math.min(DEMO_TIMES_SECONDS.length, Number(count) || DEMO_TIMES_SECONDS.length));
  return Array.from({ length: total }, (_, index) => {
    const runnerId = `SIM${String(index + 1).padStart(2, '0')}`;
    return {
      position: index + 1,
      runnerId,
      tokenCode: `5KVERDE:${runnerId}`,
      timeSeconds: DEMO_TIMES_SECONDS[index],
      isUnknown: true,
    };
  });
}
