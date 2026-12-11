import { useEffect, useRef, type RefObject } from "react";

const PIXELS_PER_STEP = 40;
const LINE_HEIGHT = 16;

export function useWheelTune(target: RefObject<HTMLElement | null>, tune: (steps: number) => void) {
  const latest = useRef(tune);

  useEffect(() => {
    latest.current = tune;
  });

  useEffect(() => {
    const el = target.current;
    if (!el) return;
    let travel = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      travel -= e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY : e.deltaY * LINE_HEIGHT;
      const steps = Math.trunc(travel / PIXELS_PER_STEP);
      if (!steps) return;
      travel -= steps * PIXELS_PER_STEP;
      latest.current(steps);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [target]);
}
