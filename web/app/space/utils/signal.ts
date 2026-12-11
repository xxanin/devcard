export type HudMode = "warp" | "locked" | "standby";

const TRAVEL_THRESHOLD = 0.02;
const WARP_BASE = 0.35;
const WARP_WOBBLE = 0.15;
const WARP_WOBBLE_PERIOD = 90;
const LOCKED_LEVEL = 0.9;
const STANDBY_LEVEL = 0.4;
const STATIC_BURST = 350;
const SCAN_FLOOR = 0.08;
const SCAN_JITTER_WINDOW = 120;
const SCAN_JITTER = 0.2;
const PROXIMITY_RANGE = 0.4;

export function isTravelling(eta: number, warp: number) {
  return eta > TRAVEL_THRESHOLD && warp > TRAVEL_THRESHOLD;
}

export function hudMode(travelling: boolean, link: number): HudMode {
  if (travelling) return "warp";
  return link >= 0 ? "locked" : "standby";
}

function baseLevel(mode: HudMode, now: number) {
  if (mode === "warp") return WARP_BASE + WARP_WOBBLE * Math.sin(now / WARP_WOBBLE_PERIOD);
  return mode === "locked" ? LOCKED_LEVEL : STANDBY_LEVEL;
}

export function proximity(tuned: number, secret: number) {
  return 1 - Math.min(Math.abs(tuned - secret) / PROXIMITY_RANGE, 1);
}

type SignalInput = { mode: HudMode; now: number; sinceTune: number; energy: number; scanning: boolean; closeness: number };

export function signalStrength({ mode, now, sinceTune, energy, scanning, closeness }: SignalInput) {
  if (scanning) {
    const jitter = sinceTune < SCAN_JITTER_WINDOW ? Math.random() * SCAN_JITTER : 0;
    return Math.min(1, SCAN_FLOOR + closeness ** 2 * (1 - SCAN_FLOOR) + jitter);
  }
  if (sinceTune >= 0 && sinceTune < STATIC_BURST) return Math.random();
  return Math.min(1, baseLevel(mode, now) + energy);
}
