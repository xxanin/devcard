const DECODE_GLYPHS = "アイウエオカキクケコサシスセソ0123456789#%/<>";
const TYPE_NOISE = "#%/<>=+0123456789";
const DECODE_DURATION = 600;
const DECODE_DELAY = 120;
const DECODE_PER_CHAR = 22;
const NOISE_TAIL = 2;

const pick = (glyphs: string) => glyphs[Math.floor(Math.random() * glyphs.length)];

export function decodeText(text: string, age: number) {
  if (age >= DECODE_DURATION) return text;
  return [...text].map((ch, i) => (ch === " " || age > DECODE_DELAY + i * DECODE_PER_CHAR ? ch : pick(DECODE_GLYPHS))).join("");
}

export function typeOn(text: string, typed: number) {
  if (typed >= text.length) return text;
  if (typed < 0) return "";
  const tail = [...text.slice(typed, typed + NOISE_TAIL)].map((ch) => (ch === " " ? ch : pick(TYPE_NOISE))).join("");
  return text.slice(0, typed) + tail;
}
