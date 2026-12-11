export function commonPrefix(words: string[]) {
  let prefix = words[0] ?? "";
  for (const word of words) {
    while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

export function deleteWordBefore(value: string, caret: number) {
  const head = value.slice(0, caret).replace(/\S+\s*$/, "");
  return { value: head + value.slice(caret), caret: head.length };
}

export type Completion = { value: string } | { candidates: string[] };

export function complete(value: string, commands: string[], targets: string[]): Completion | null {
  const parts = value.split(" ");
  const word = parts[parts.length - 1].toLowerCase();
  const pool = parts.length > 1 ? targets : commands;
  const hits = pool.filter((name) => name.startsWith(word));
  if (!hits.length) return null;
  const replace = (replacement: string) => [...parts.slice(0, -1), replacement].join(" ");
  if (hits.length === 1) return { value: replace(`${hits[0]} `) };
  const prefix = commonPrefix(hits);
  if (prefix.length > word.length) return { value: replace(prefix) };
  return { candidates: hits };
}
