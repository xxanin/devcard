const VISITS = "devcard-visits";
const SESSION = "devcard-session";
const FOUND = "devcard-found";
const VISITED = "devcard-visited";
const SPACE = "devcard-space";

export function countVisit() {
  let visits = Number(localStorage.getItem(VISITS) || 0);
  if (!sessionStorage.getItem(SESSION)) {
    visits += 1;
    localStorage.setItem(VISITS, String(visits));
    sessionStorage.setItem(SESSION, "1");
  }
  return visits;
}

export const rememberSpace = (on: boolean) => localStorage.setItem(SPACE, on ? "1" : "0");

export const secretFound = () => localStorage.getItem(FOUND) === "1";

export const rememberSecretFound = () => localStorage.setItem(FOUND, "1");

export const visitedLinks = () => new Set<number>(JSON.parse(localStorage.getItem(VISITED) || "[]"));

export const rememberVisited = (visited: Set<number>) => localStorage.setItem(VISITED, JSON.stringify([...visited]));
