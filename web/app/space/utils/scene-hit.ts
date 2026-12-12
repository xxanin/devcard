import type { Target } from "./targets";

export type Disc = { target: Target; x: number; y: number; radius: number };

const MIN_HIT_RADIUS = 18;

export function discAt(discs: Disc[], x: number, y: number): Target | null {
  let best: Disc | null = null;
  for (const disc of discs) {
    const reach = Math.max(disc.radius, MIN_HIT_RADIUS);
    if (Math.hypot(x - disc.x, y - disc.y) > reach) continue;
    if (!best || disc.radius < best.radius) best = disc;
  }
  return best?.target ?? null;
}
