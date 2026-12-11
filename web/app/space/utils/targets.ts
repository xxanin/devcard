import { profile, type Moon } from "@/app/data/profile";

export type Target = { link: number; moon: number };

export const HOME: Target = { link: -1, moon: -1 };
export const SECRET_LINK = profile.links.findIndex((link) => link.secret);
export const OPEN_LINKS = profile.links.flatMap((link, i) => (link.secret ? [] : [i]));

export const MIN_FREQUENCY = 139;
export const MAX_FREQUENCY = 143;
export const FREE_TUNE_STEP = 0.01;
const HOME_FREQUENCY = 140;
const FIRST_CHANNEL = 140.15;
const LINK_STEP = 0.37;
const MOON_STEP = 0.11;
const BAND_WIDTH = 1.8;
const MOON_TINT_SHARE = 0.7;
const MOON_TINT_GREY = 150;
const ACTIVE_MOON_GLOW = 160;
const SIZE_UNIT = 128;

export const labels = [
  ...profile.links.map((link, i) => ({ text: link.label, link: i, moon: -1, tag: "", head: link.tag, color: "", card: link.card })),
  ...profile.links.flatMap((link, i) =>
    (link.satellites ?? []).map((sat, j) => ({ text: sat.label, link: i, moon: j, tag: sat.tag, head: sat.tag, color: sat.color, card: sat.card })),
  ),
];

export type Label = (typeof labels)[number];

export const sameTarget = (a: Target, b: Target) => a.link === b.link && a.moon === b.moon;

export function tuningOrder(found: boolean): Target[] {
  const reachable = profile.links.flatMap((link, i) => {
    if (link.secret && !found) return [];
    return [{ link: i, moon: -1 }, ...(link.satellites ?? []).map((_, j) => ({ link: i, moon: j }))];
  });
  return [HOME, ...reachable];
}

export function frequency(link: number, moon: number) {
  if (link < 0) return HOME_FREQUENCY;
  return FIRST_CHANNEL + ((link * LINK_STEP + (moon + 1) * MOON_STEP) % BAND_WIDTH);
}

function entryOf(link: number, moon: number) {
  const entry = profile.links[link];
  return moon >= 0 ? entry?.satellites?.[moon] : entry;
}

export function targetName(link: number, moon: number) {
  const entry = profile.links[link];
  if (!entry) return "HOME";
  return moon >= 0 ? `${entry.label} / ${entry.satellites?.[moon]?.label}` : entry.label;
}

export function brief(link: number, moon: number) {
  return entryOf(link, moon)?.brief ?? profile.brief;
}

export function satelliteAt(link: number, moon: number) {
  return profile.links[link]?.satellites?.[moon];
}

export const moonCounts = () => new Uint32Array(profile.links.map((link) => link.satellites?.length ?? 0));

export const rogueMask = () => new Uint8Array(profile.links.map((link) => (link.secret ? 1 : 0)));

function moonBytes(moon: Moon) {
  const rgb = parseInt(moon.color.slice(1), 16);
  const tint = (channel: number) => Math.round(channel * MOON_TINT_SHARE + MOON_TINT_GREY * (1 - MOON_TINT_SHARE));
  return [tint(rgb >> 16), tint((rgb >> 8) & 255), tint(rgb & 255), moon.active ? ACTIVE_MOON_GLOW : 0, Math.round((moon.size ?? 1) * SIZE_UNIT)];
}

export const moonStyle = () => new Uint8Array(profile.links.flatMap((link) => (link.satellites ?? []).flatMap(moonBytes)));
