import { useEffect, type RefObject } from "react";

const MAX_ENERGY = 0.45;
const ENERGY_PER_PIXEL = 0.0006;

export function usePointerEnergy(state: RefObject<{ energy: number }>) {
  useEffect(() => {
    let last: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => {
      if (last) {
        const moved = Math.hypot(e.clientX - last.x, e.clientY - last.y);
        state.current.energy = Math.min(MAX_ENERGY, state.current.energy + moved * ENERGY_PER_PIXEL);
      }
      last = { x: e.clientX, y: e.clientY };
    };
    addEventListener("pointermove", onMove);
    return () => removeEventListener("pointermove", onMove);
  }, [state]);
}
