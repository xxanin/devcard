import { useRef, type PointerEvent } from "react";

const PIXELS_PER_STEP = 10;

export function useDragTune(tune: (steps: number) => void) {
  const anchor = useRef<number | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    anchor.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (anchor.current === null) return;
    const steps = Math.trunc((e.clientX - anchor.current) / PIXELS_PER_STEP);
    if (!steps) return;
    anchor.current += steps * PIXELS_PER_STEP;
    tune(steps);
  };

  const release = () => {
    anchor.current = null;
  };

  return { onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release };
}
