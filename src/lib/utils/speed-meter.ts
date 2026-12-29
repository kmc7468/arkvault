// In bytes per second
export const createSpeedMeter = (timeWindow = 3000, minInterval = 200, warmupPeriod = 500) => {
  const samples: { t: number; b: number }[] = [];
  let lastSpeed = 0;
  let startTime: number | null = null;

  return (bytesNow?: number) => {
    if (bytesNow === undefined) return lastSpeed;

    const now = performance.now();

    if (startTime === null) {
      startTime = now;
    }

    const lastSample = samples[samples.length - 1];
    if (lastSample && now - lastSample.t < minInterval) {
      return lastSpeed;
    }

    samples.push({ t: now, b: bytesNow });

    const cutoff = now - timeWindow;
    while (samples.length > 2 && samples[0]!.t < cutoff) samples.shift();

    if (samples.length < 2) {
      return lastSpeed;
    }

    const first = samples[0]!;
    const dt = now - first.t;
    const db = bytesNow - first.b;

    if (dt >= minInterval) {
      const instantSpeed = (db / dt) * 1000;
      // Apply EMA for smoother speed transitions
      const alpha = 0.3;
      const rawSpeed =
        lastSpeed === 0 ? instantSpeed : alpha * instantSpeed + (1 - alpha) * lastSpeed;

      // Apply warmup ramp to prevent initial overestimation
      const elapsed = now - startTime;
      const warmupWeight = Math.min(1, elapsed / warmupPeriod);
      lastSpeed = rawSpeed * warmupWeight;
    }

    return lastSpeed;
  };
};
