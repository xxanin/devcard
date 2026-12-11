import { useEffect, type RefObject } from "react";

import { clockText, durationText } from "../utils/format";

const TICK = 1000;

type Targets = {
  clock: RefObject<HTMLElement | null>;
  view: RefObject<HTMLElement | null>;
  uptime: RefObject<HTMLElement | null>;
};

export function useHudClock({ clock, view, uptime }: Targets) {
  useEffect(() => {
    const bornAt = performance.now();
    const tick = () => {
      if (clock.current) clock.current.textContent = clockText();
      if (view.current) view.current.textContent = `${innerWidth}×${innerHeight}`;
      if (uptime.current) uptime.current.textContent = durationText(Math.floor((performance.now() - bornAt) / TICK));
    };
    tick();
    const timer = setInterval(tick, TICK);
    return () => clearInterval(timer);
  }, [clock, view, uptime]);
}
