import { profile } from "@/app/data/profile";

import { HOME, type Target } from "./targets";

const NON_WORD = /[^a-z0-9]+/g;

function slug(text: string) {
  return text.toLowerCase().replace(NON_WORD, "-").replace(/^-|-$/g, "");
}

function slugOf({ link, moon }: Target) {
  const entry = profile.links[link];
  if (!entry) return "";
  const moonEntry = entry.satellites?.[moon];
  return slug(moonEntry ? moonEntry.label : entry.label);
}

export function targetFromHash(hash: string, found: boolean): Target | null {
  const wanted = decodeURIComponent(hash.slice(1)).toLowerCase();
  if (!wanted) return null;
  for (const [link, entry] of profile.links.entries()) {
    if (entry.secret && !found) continue;
    if (slug(entry.label) === wanted) return { link, moon: -1 };
    const moon = entry.satellites?.findIndex((sat) => slug(sat.label) === wanted) ?? -1;
    if (moon >= 0) return { link, moon };
  }
  return null;
}

export function writeHash(target: Target) {
  const name = target.link === HOME.link ? "" : slugOf(target);
  history.replaceState(history.state, "", name ? `#${name}` : location.pathname + location.search);
}
