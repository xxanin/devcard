import { call, type Mood } from "@/app/data/call.config";

const CORRUPT_GLYPHS = "#%/<>=+▓▒░01アイウエオ";
const LEVEL: Record<Mood, number> = { calm: 0, uneasy: 1, glitch: 2, meltdown: 3 };
const DEFAULT_NOISE = [0, 0, 0.05, 0.18];
const RESTING_NOISE_SHARE = 0.2;
export const GLITCH_LEVEL = 2;
export const MELTDOWN_LEVEL = 3;

export const lines = call.lines.map((line) => ({ ...line, level: LEVEL[line.mood ?? "calm"] }));

export type CallLine = (typeof lines)[number];

function corrupt(text: string, amount: number) {
  const glyph = () => CORRUPT_GLYPHS[Math.floor(Math.random() * CORRUPT_GLYPHS.length)];
  return [...text].map((ch) => (ch !== " " && Math.random() < amount ? glyph() : ch)).join("");
}

export function visibleText(line: CallLine, typed: number, talking: boolean) {
  const shown = line.text.slice(0, typed);
  const noise = line.noise ?? DEFAULT_NOISE[line.level];
  if (noise <= 0) return shown;
  if (talking) return corrupt(shown, noise);
  if (line.level >= MELTDOWN_LEVEL) return corrupt(shown, noise * RESTING_NOISE_SHARE);
  return shown;
}

export function portraitFor(line: CallLine, open: boolean) {
  if (open && line.level >= GLITCH_LEVEL) return call.broken ?? call.portrait;
  return call.portrait;
}
