const VISITS = "devcard-visits";
const SESSION = "devcard-session";
const FOUND = "devcard-found";
const VISITED = "devcard-visited";
const SPACE = "devcard-space";

export function read(key: string, store: "local" | "session" = "local") {
  try {
    return (store === "local" ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

export function write(key: string, value: string, store: "local" | "session" = "local") {
  try {
    (store === "local" ? localStorage : sessionStorage).setItem(key, value);
  } catch {}
}

export function countVisit() {
  let visits = Number(read(VISITS)) || 0;
  if (!read(SESSION, "session")) {
    visits += 1;
    write(VISITS, String(visits));
    write(SESSION, "1", "session");
  }
  return visits;
}

export const rememberSpace = (on: boolean) => write(SPACE, on ? "1" : "0");

export const secretFound = () => read(FOUND) === "1";

export const rememberSecretFound = () => write(FOUND, "1");

function parseVisited(raw: string | null): number[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === "number") : [];
  } catch {
    return [];
  }
}

export const visitedLinks = () => new Set<number>(parseVisited(read(VISITED)));

export const rememberVisited = (visited: Set<number>) => write(VISITED, JSON.stringify([...visited]));
