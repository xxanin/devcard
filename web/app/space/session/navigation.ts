import type { RefObject } from "react";

import { profile } from "@/app/data/profile";

import type { HudApi } from "../hud/hud";
import type { Space } from "../utils/engine-loader";
import { writeHash } from "../utils/deep-link";
import { openUrl } from "../utils/open-url";
import { discAt } from "../utils/scene-hit";
import { sfx } from "../utils/sfx";
import { rememberSecretFound, rememberVisited, visitedLinks } from "../utils/storage";
import { FREE_TUNE_STEP, HOME, labels, OPEN_LINKS, SECRET_LINK, sameTarget, satelliteAt, tuningOrder, type Target } from "../utils/targets";
import type { SessionState } from "./session-state";

const UNLOCK_DELAY = 1600;
const UNLOCK_MESSAGE_DELAY = 900;
const TARGET_SELECTOR = "main [data-link], .labels [data-link]";

type Deps = {
  space: Space;
  canvas: HTMLCanvasElement;
  panel: HTMLElement;
  labelEls: (HTMLElement | null)[];
  state: SessionState;
  hud: RefObject<HudApi | null>;
  found: RefObject<boolean>;
  openTerminal(): void;
};

function targetOf(el: HTMLElement): Target {
  return { link: Number(el.dataset.link), moon: el.dataset.moon ? Number(el.dataset.moon) : -1 };
}

function targetElement(e: Event) {
  return (e.target as Element).closest<HTMLElement>(TARGET_SELECTOR);
}

function isTouch(e: Event) {
  return "pointerType" in e && (e as PointerEvent).pointerType !== "mouse";
}

function isArrow(key: string) {
  return key === "ArrowLeft" || key === "ArrowRight";
}

export function createNavigation({ space, canvas, panel, labelEls, state, hud, found, openTerminal }: Deps) {
  const list = panel.querySelector<HTMLElement>(":scope > ul")!;
  const rows = [...list.querySelectorAll<HTMLElement>("li[data-link]")];
  const links = [...list.querySelectorAll<HTMLElement>("a")];
  const secretRow = list.querySelector<HTMLElement>(`:scope > li[data-link="${SECRET_LINK}"]`);
  const visited = visitedLinks();
  let hovered = -1;
  let tuned = false;
  let peek: Target | null = null;
  let peekedLabel: Element | null = null;
  let pointer: { x: number; y: number } | null = null;
  let sceneHover: Target | null = null;

  const labelOnScreen = (target: Target) => {
    const k = labels.findIndex((label) => label.link === target.link && label.moon === target.moon);
    return k >= 0 && state.shown[k] !== 0;
  };

  const visibleLabel = (wanted: Target) => {
    if (wanted.moon < 0 || labelOnScreen(wanted)) return wanted;
    return { link: wanted.link, moon: -1 };
  };

  const highlightedLabels = () => {
    const wanted = [tuned ? state.current : null, peek].filter((target) => target !== null);
    return wanted.map(visibleLabel);
  };

  const markLabels = () => {
    const show = highlightedLabels();
    labels.forEach((label, k) => {
      const el = labelEls[k];
      const on = show.some((target) => sameTarget(label, target));
      if (!el || on === el.hasAttribute("data-on")) return;
      el.toggleAttribute("data-on", on);
      if (on && label.card) sfx.card();
    });
  };

  const rowOpen = (row: HTMLElement, link: number) => {
    if (hovered >= 0) return hovered === link;
    return row.querySelector(":focus-visible") !== null || (tuned && state.current.link === link);
  };

  const markRows = () => {
    for (const row of rows) {
      const target = targetOf(row);
      if (sameTarget(target, state.current)) row.dataset.active = sameTarget(target, state.pinned) ? "pin" : "lock";
      else delete row.dataset.active;
      if (row.querySelector("ul")) row.toggleAttribute("data-open", rowOpen(row, target.link));
    }
  };

  const mark = () => {
    markLabels();
    markRows();
  };

  const showSecret = () => {
    secretRow?.removeAttribute("hidden");
    list.setAttribute("data-count", String(profile.links.length));
  };

  const unlockSecret = () => {
    found.current = true;
    rememberSecretFound();
    space.reveal(SECRET_LINK);
    showSecret();
    secretRow?.classList.add("arrived");
    sfx.alert();
    setTimeout(() => {
      hud.current?.ping();
      hud.current?.say("Unknown signal detected · logged as uplink 05");
    }, UNLOCK_MESSAGE_DELAY);
  };

  const recordVisit = (link: number) => {
    if (!OPEN_LINKS.includes(link) || visited.has(link)) return;
    visited.add(link);
    rememberVisited(visited);
    if (!found.current && OPEN_LINKS.every((open) => visited.has(open))) setTimeout(unlockSecret, UNLOCK_DELAY);
  };

  const go = (target: Target) => {
    recordVisit(target.link);
    if (!sameTarget(target, state.current)) sfx.tune();
    state.current = target;
    writeHash(target);
    space.focus(target.link, target.moon);
    hud.current?.tune(target.link, target.moon);
    mark();
  };

  const pin = (target: Target) => {
    state.pinned = target;
    tuned = true;
    go(target);
  };

  const goHome = () => {
    state.pinned = HOME;
    go(HOME);
  };

  const tune = (step: number) => {
    const order = tuningOrder(found.current);
    const at = order.findIndex((target) => sameTarget(target, state.current));
    pin(order[(at + step + order.length) % order.length]);
  };

  const setPeek = (next: Target | null) => {
    if (next?.link === peek?.link && next?.moon === peek?.moon) return;
    peek = next;
    mark();
  };

  const onFocus = (e: Event) => {
    if (isTouch(e)) return;
    const el = targetElement(e);
    if (el?.closest("main")) setPeek(targetOf(el));
  };

  const onBlur = (e: Event) => {
    if (isTouch(e)) return;
    const next = ((e as FocusEvent).relatedTarget ?? (e as PointerEvent).relatedTarget) as Element | null;
    if (!next?.closest?.("main [data-link]")) setPeek(null);
  };

  const onTrack = (e: PointerEvent) => {
    if (isTouch(e)) return;
    const label = (e.target as Element).closest(".label");
    if (label !== peekedLabel) {
      peekedLabel = label;
      if (label && !label.hasAttribute("data-on") && label.querySelector(".card")) sfx.card();
    }
    const el = targetElement(e);
    const row = el?.closest("main") ? Number(el.dataset.link) : -1;
    if (row === hovered) return;
    hovered = row;
    mark();
  };

  const onLeaveList = (e: PointerEvent) => {
    if (isTouch(e)) return;
    hovered = -1;
    mark();
  };

  const onScenePointer = (e: PointerEvent) => {
    pointer = isTouch(e) ? null : { x: e.clientX, y: e.clientY };
  };

  const onSceneLeave = () => {
    pointer = null;
    sceneHover = null;
    canvas.style.cursor = "";
  };

  const trackScene = () => {
    const hit = pointer ? discAt(state.discs, pointer.x, pointer.y) : null;
    if (hit?.link === sceneHover?.link && hit?.moon === sceneHover?.moon) return;
    sceneHover = hit;
    canvas.style.cursor = hit ? "pointer" : "";
    setPeek(hit);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => hud.current?.say(`Copied ${text} to clipboard`),
      () => hud.current?.say(`Clipboard blocked. Address: ${text}`),
    );
    sfx.lock();
  };

  const onClick = (e: MouseEvent) => {
    const el = targetElement(e);
    const inPanel = !!el?.closest("main");
    if (inPanel && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return;
    const target = el ? targetOf(el) : HOME;
    const copy = satelliteAt(target.link, target.moon)?.copy;
    if (copy) {
      e.preventDefault();
      copyToClipboard(copy);
      return;
    }
    if (inPanel) {
      e.preventDefault();
      if (sameTarget(target, state.current)) openUrl(el?.querySelector("a")?.getAttribute("href") ?? "");
      else pin(target);
      return;
    }
    if (el?.closest(".labels")) pin(target);
    else if (e.target === canvas) {
      const hit = discAt(state.discs, e.clientX, e.clientY);
      if (hit) pin(hit);
      else goHome();
    }
  };

  const moveListFocus = (down: boolean) => {
    const visible = links.filter((a) => !a.closest("li li") || a.closest("li[data-open]"));
    const at = visible.indexOf(document.activeElement as HTMLElement);
    const step = down ? 1 : -1;
    const first = down ? 0 : visible.length - 1;
    const next = at < 0 ? first : at + step;
    visible[(next + visible.length) % visible.length]?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as Element).closest?.("input, textarea, .call")) return;
    if (e.key === "/") {
      e.preventDefault();
      openTerminal();
    } else if (e.shiftKey && isArrow(e.key)) {
      e.preventDefault();
      hud.current?.freeTune(e.key === "ArrowLeft" ? -FREE_TUNE_STEP : FREE_TUNE_STEP);
    } else if (e.key === "Escape") {
      goHome();
    } else if (isArrow(e.key)) {
      e.preventDefault();
      tune(e.key === "ArrowLeft" ? -1 : 1);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      moveListFocus(e.key === "ArrowDown");
    }
  };

  const attach = () => {
    if (found.current) showSecret();
    document.addEventListener("pointerover", onFocus);
    document.addEventListener("pointerout", onBlur);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerover", onTrack);
    list.addEventListener("pointerleave", onLeaveList);
    canvas.addEventListener("pointermove", onScenePointer);
    canvas.addEventListener("pointerleave", onSceneLeave);
  };

  const detach = () => {
    document.removeEventListener("pointerover", onTrack);
    list.removeEventListener("pointerleave", onLeaveList);
    canvas.removeEventListener("pointermove", onScenePointer);
    canvas.removeEventListener("pointerleave", onSceneLeave);
    canvas.style.cursor = "";
    for (const row of rows) {
      delete row.dataset.active;
      row.removeAttribute("data-open");
    }
    document.removeEventListener("pointerover", onFocus);
    document.removeEventListener("pointerout", onBlur);
    document.removeEventListener("focusin", onFocus);
    document.removeEventListener("focusout", onBlur);
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onKey);
  };

  return { attach, detach, tune, markLabels, trackScene, warp: (link: number, moon: number) => pin({ link, moon }) };
}
