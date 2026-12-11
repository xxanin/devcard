import { prefersReducedMotion } from "./reduced-motion";

export function transition(update: () => void) {
  if (!document.startViewTransition || prefersReducedMotion()) update();
  else document.startViewTransition(update);
}
