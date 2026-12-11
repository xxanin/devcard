const WINDOW = 1000;
const SLOW_FRAME = 20;
const FAST_FRAME = 17.5;
const STALL = 100;
const WARMUP = 2500;
const DROP = 0.7;
const RAISE = 1.15;
const MIN_SHARE = 0.3;

export function createAdaptiveBudget(full: number) {
  let budget = full;
  let ceiling = full;
  let started = NaN;
  let windowStart = NaN;
  let last = NaN;
  let frames = 0;

  const sample = (now: number) => {
    if (Number.isNaN(started)) started = now;
    const dt = now - last;
    last = now;
    if (now - started < WARMUP || !(dt < STALL)) {
      windowStart = now;
      frames = 0;
      return false;
    }
    frames += 1;
    if (now - windowStart < WINDOW) return false;
    const average = (now - windowStart) / frames;
    windowStart = now;
    frames = 0;
    if (average > SLOW_FRAME && budget > full * MIN_SHARE) {
      ceiling = budget;
      budget = Math.max(budget * DROP, full * MIN_SHARE);
      return true;
    }
    const raised = Math.min(budget * RAISE, full);
    if (average < FAST_FRAME && raised < ceiling) {
      budget = raised;
      return true;
    }
    return false;
  };

  return { sample, budget: () => budget };
}
