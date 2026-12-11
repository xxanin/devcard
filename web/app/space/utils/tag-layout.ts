import { overlap, type Box } from "./card-placement";

export type TagSample = { k: number; x: number; y: number; width: number; height: number; priority: number };

const TAG_LEFT = 16;
const TAG_BOTTOM = 8;
const TAG_GAP = 2;
const NUDGE_TRIES = 4;
const SCREEN_MARGIN = 8;

export function tagBox(x: number, y: number, width: number, height: number, dy = 0): Box {
  const top = y - TAG_BOTTOM - height + dy;
  return { l: x + TAG_LEFT, t: top, r: x + TAG_LEFT + width, b: top + height };
}

export function horizontalNudge(x: number, width: number) {
  const left = x + TAG_LEFT;
  if (left < SCREEN_MARGIN) return SCREEN_MARGIN - left;
  return Math.min(0, innerWidth - SCREEN_MARGIN - left - width);
}

function candidateShifts(height: number) {
  const step = height + TAG_GAP;
  const shifts = [0];
  for (let i = 1; i <= NUDGE_TRIES; i++) shifts.push(-step * i, step * i);
  return shifts;
}

export function nudgeTags(tags: TagSample[]) {
  const placed: Box[] = [];
  const shifts = new Map<number, { dx: number; dy: number }>();
  for (const tag of [...tags].sort((a, b) => b.priority - a.priority)) {
    const dx = horizontalNudge(tag.x, tag.width);
    const boxAt = (dy: number) => tagBox(tag.x + dx, tag.y, tag.width, tag.height, dy);
    const free = candidateShifts(tag.height).find((dy) => placed.every((other) => overlap(boxAt(dy), other) === 0)) ?? 0;
    placed.push(boxAt(free));
    shifts.set(tag.k, { dx, dy: free });
  }
  return shifts;
}
