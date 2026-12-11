export type Box = { l: number; t: number; r: number; b: number };
type Rectish = { left: number; top: number; right: number; bottom: number };
type Spot = { key: string; dx: number; dy: number };

const OBSTACLE_PAD = 8;
const GAP_X = 28;
const BELOW = 24;
const ABOVE_CLEAR = 40;
const CENTERED_BELOW = 48;
const CENTERED_ABOVE_EXTRA = 16;
const SCREEN_MARGIN = 12;
const OFFSCREEN_PENALTY = 1000;
const LINK_INSET = 16;

export const box = (rect: Rectish, pad = OBSTACLE_PAD): Box => ({ l: rect.left - pad, t: rect.top - pad, r: rect.right + pad, b: rect.bottom + pad });

export function overlap(a: Box, b: Box) {
  const width = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l));
  const height = Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  return width * height;
}

function candidateSpots(width: number, height: number): Spot[] {
  const above = -ABOVE_CLEAR - height;
  return [
    { key: "right-below", dx: GAP_X, dy: BELOW },
    { key: "left-below", dx: -GAP_X - width, dy: BELOW },
    { key: "right-above", dx: GAP_X, dy: above },
    { key: "left-above", dx: -GAP_X - width, dy: above },
    { key: "below", dx: -width / 2, dy: CENTERED_BELOW },
    { key: "above", dx: -width / 2, dy: above - CENTERED_ABOVE_EXTRA },
  ];
}

function offscreen(card: Box) {
  return (
    Math.max(0, SCREEN_MARGIN - card.l) +
    Math.max(0, card.r - innerWidth + SCREEN_MARGIN) +
    Math.max(0, SCREEN_MARGIN - card.t) +
    Math.max(0, card.b - innerHeight + SCREEN_MARGIN)
  );
}

export function cardBox(x: number, y: number, spot: Spot, width: number, height: number): Box {
  return { l: x + spot.dx, t: y + spot.dy, r: x + spot.dx + width, b: y + spot.dy + height };
}

export function placeCard(x: number, y: number, width: number, height: number, taken: Box[], previous?: string) {
  const cost = (spot: Spot) => {
    const card = cardBox(x, y, spot, width, height);
    return offscreen(card) * OFFSCREEN_PENALTY + taken.reduce((sum, other) => sum + overlap(card, other), 0);
  };
  const minDx = SCREEN_MARGIN - x;
  const maxDx = innerWidth - SCREEN_MARGIN - width - x;
  const keepOnScreen = (spot: Spot) => ({ ...spot, dx: Math.min(Math.max(spot.dx, minDx), maxDx) });
  const spots = candidateSpots(width, height).map(keepOnScreen);
  const kept = spots.find((spot) => spot.key === previous);
  if (kept && cost(kept) === 0) return kept;
  return spots.reduce((best, spot) => (cost(spot) < cost(best) ? spot : best));
}

export function connectorStyle(spot: Spot, width: number, height: number) {
  const x = Math.min(Math.max(0, spot.dx + LINK_INSET), spot.dx + width - LINK_INSET);
  const y = spot.dy > 0 ? spot.dy : spot.dy + height;
  const horizontal = y > 0 ? "top" : "bottom";
  const vertical = x > 0 ? "right" : "left";
  return `left:${Math.min(0, x)}px;top:${Math.min(0, y)}px;width:${Math.abs(x)}px;height:${Math.abs(y)}px;border-${horizontal}-width:${x ? 1 : 0}px;border-${vertical}-width:1px`;
}
