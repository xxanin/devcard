export type SectorPlace = { x: number; width: number };
type Rect = { left: number; top: number; right: number; bottom: number };
export type SectorAvoid = { hud: Rect | null; term: Rect | null };

export const SECTOR_MAX_WIDTH = 440;
const RING_REACH = 1.15;
const RING_GAP = 16;
const SCREEN_EDGE = 24;
const MIN_ROOM = 300;
const MIN_LEFT_WIDTH = 372;
const MIN_COLUMN_WIDTH = 360;
const COLUMN_CLEARANCE = 32;
const PANEL_GAP = 16;
const HUD_GAP = 16;
const VIEWPORT_EDGE = 16;
const LOCK_MIN_RADIUS = 4;
const WARP_SHOW = 0.05;
const WARP_HIDE = 0.25;
export const RING_SCALE = 2.3;
export const DY_EASING = 0.2;

export function lockedLink(aimed: number, shown: number, warp: number) {
  if (aimed === shown) return warp > WARP_HIDE ? -1 : aimed;
  return warp < WARP_SHOW ? aimed : -1;
}

export function aimedLink(radius: number, link: number, moon: number) {
  return radius > LOCK_MIN_RADIUS && moon < 0 ? link : -1;
}

export function sectorPlace(x: number, radius: number, rightLimit: number): SectorPlace {
  const reach = radius * RING_REACH + RING_GAP;
  const leftRoom = x - reach - SCREEN_EDGE;
  const obstacle = rightLimit - PANEL_GAP;
  const rightRoom = obstacle - (x + reach);
  if (leftRoom >= MIN_ROOM) {
    const width = Math.min(SECTOR_MAX_WIDTH, Math.max(leftRoom, MIN_LEFT_WIDTH));
    return { x: Math.max(-reach - width, SCREEN_EDGE - x), width };
  }
  if (rightRoom >= MIN_ROOM) return { x: reach, width: Math.min(SECTOR_MAX_WIDTH, rightRoom) };
  const width = Math.min(SECTOR_MAX_WIDTH, Math.max(MIN_COLUMN_WIDTH, x - radius * RING_REACH - COLUMN_CLEARANCE));
  return { x: SCREEN_EDGE - x, width };
}

function clearsBelow(cardLeft: number, rect: Rect | null) {
  return rect && cardLeft < rect.right ? rect.bottom + HUD_GAP : VIEWPORT_EDGE;
}

function clearsAbove(cardLeft: number, rect: Rect | null) {
  return rect && cardLeft < rect.right ? rect.top - HUD_GAP : innerHeight - VIEWPORT_EDGE;
}

export function sectorShift(cardLeft: number, y: number, height: number, avoid: SectorAvoid) {
  const top = y - height / 2;
  const minTop = clearsBelow(cardLeft, avoid.hud);
  const maxBottom = clearsAbove(cardLeft, avoid.term);
  return Math.min(Math.max(0, minTop - top), maxBottom - height - top);
}
