import { useEffect, type RefObject } from "react";

const AIM_SELECTOR = "main a, main button, .label > span:not(.card)";
const MARGIN = 4;

export function useReticle(active: boolean, reticle: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = reticle.current;
    if (!active || !el) return;
    let aim: Element | null = null;
    let raf = 0;

    const follow = () => {
      raf = requestAnimationFrame(follow);
      if (!aim) return;
      const rect = aim.getBoundingClientRect();
      el.style.transform = `translate3d(${Math.round(rect.left) - MARGIN}px,${Math.round(rect.top) - MARGIN}px,0)`;
      el.style.width = `${Math.round(rect.width) + MARGIN * 2}px`;
      el.style.height = `${Math.round(rect.height) + MARGIN * 2}px`;
    };

    const setAim = (next: Element | null) => {
      if (next === aim) return;
      if (!aim && next) el.classList.add("snap");
      aim = next;
      el.classList.toggle("on", !!next);
      requestAnimationFrame(() => el.classList.remove("snap"));
    };

    const onOver = (e: Event) => setAim((e.target as Element).closest(AIM_SELECTOR));
    const onOut = (e: PointerEvent) => {
      if (!(e.relatedTarget as Element | null)?.closest(AIM_SELECTOR)) setAim(null);
    };
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element;
      if (target.matches(":focus-visible")) setAim(target.closest(AIM_SELECTOR));
    };
    const onFocusOut = () => setAim(null);

    raf = requestAnimationFrame(follow);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, [active, reticle]);
}
