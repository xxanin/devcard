import type { RefObject } from "react";

import type { HudApi } from "../hud/hud";
import { createAdaptiveBudget } from "../utils/adaptive-resolution";
import { box, cardBox, connectorStyle, overlap, placeCard, type Box } from "../utils/card-placement";
import { frameBuffer, readBlip, readLabel, readTelemetry, type LabelSample, type Telemetry } from "../utils/engine-frame";
import type { Space } from "../utils/engine-loader";
import { aimedLink, DY_EASING, lockedLink, RING_SCALE, SECTOR_MAX_WIDTH, sectorPlace, sectorShift, type SectorPlace } from "../utils/sector-placement";
import type { Disc } from "../utils/scene-hit";
import { nudgeTags, tagBox, type TagSample } from "../utils/tag-layout";
import { labels, type Label } from "../utils/targets";
import type { SessionState } from "./session-state";

const SIDE_PANEL_QUERY = "(min-width: 800px), (max-height: 500px)";
const PANEL_OVERLAP = 96;
const FLYOUT_QUERY = "(min-width: 800px) and (min-height: 1000px)";
const MAX_DPR = 2;
const PIXEL_BUDGET = 3.5e6;
const VISIBLE_ALPHA = 0.02;
const PANEL_TOP_CLEARANCE = 24;
const TAG_PAD = 4;
const NUDGE_EASING = 0.3;
const ON_PRIORITY = 2;
const PLANET_PRIORITY = 1;
const NO_LOCK = -2;
const GALAXY_HIT_SCALE = 0.6;

type Deps = {
  space: Space;
  canvas: HTMLCanvasElement;
  panel: HTMLElement;
  labelEls: (HTMLElement | null)[];
  ring: HTMLElement | null;
  hud: RefObject<HudApi | null>;
  state: SessionState;
  onLabelsShown(): void;
  onFrame(): void;
  onLost(): void;
};

type Size = { width: number; height: number };

const sizeOf = (el: HTMLElement): Size => ({ width: el.offsetWidth, height: el.offsetHeight });

export function createFrameLoop({ space, canvas, panel, labelEls, ring, hud, state, onLabelsShown, onFrame, onLost }: Deps) {
  const list = panel.querySelector<HTMLElement>(":scope > ul")!;
  const out = frameBuffer(labels.length, space.blip_count());
  const cardSpots = new Map<number, string>();
  const cardSizes = new Map<number, Size>();
  const sectorHeights = new Map<string, number>();
  const nudges = labels.map(() => ({ dx: 0, dy: 0 }));
  const tags = labelEls.map((el) => el?.querySelector<HTMLElement>(":scope > span") ?? null);
  const tagSizes = tags.map((tag) => (tag ? sizeOf(tag) : { width: 0, height: 0 }));
  const flyoutMedia = matchMedia(FLYOUT_QUERY);
  const sidePanelMedia = matchMedia(SIDE_PANEL_QUERY);
  const budget = createAdaptiveBudget(PIXEL_BUDGET);
  let panelRect = panel.getBoundingClientRect();
  let hudRect: DOMRect | null = null;
  let termRect: DOMRect | null = null;
  let flyoutLayout = flyoutMedia.matches;
  let lockShown = NO_LOCK;
  let sector: SectorPlace = { x: 0, width: SECTOR_MAX_WIDTH };
  let sectorDy = NaN;
  let ringSize = -1;
  let resizePending = false;
  let raf = 0;

  const sceneHeight = (wide: boolean) => (wide ? innerHeight : Math.min(innerHeight, panel.offsetTop + PANEL_OVERLAP));

  const resize = () => {
    resizePending = false;
    const width = innerWidth;
    const wide = sidePanelMedia.matches;
    const height = sceneHeight(wide);
    canvas.style.height = wide ? "" : `${height}px`;
    const dpr = Math.min(devicePixelRatio, MAX_DPR, Math.sqrt(budget.budget() / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    panelRect = panel.getBoundingClientRect();
    hudRect = document.querySelector(".scene-hud")?.getBoundingClientRect() ?? null;
    termRect = document.querySelector(".term-btn")?.getBoundingClientRect() ?? null;
    flyoutLayout = flyoutMedia.matches;
    const panelShare = wide ? (width - panelRect.left) / width : 0;
    space.resize(canvas.width, canvas.height, canvas.width / width, panelShare);
  };

  const requestResize = () => {
    resizePending = true;
  };

  const openFlyout = () => (flyoutLayout ? list.querySelector<HTMLElement>(":scope > li[data-open] > ul") : null);

  const openSector = () => (ring?.hasAttribute("data-on") ? ring.querySelector<HTMLElement>(`.sector[data-for="${ring.dataset.link}"]`) : null);

  const coverBoxes = () => [
    ...[openFlyout(), openSector()].flatMap((el) => (el ? [box(el.getBoundingClientRect(), 0)] : [])),
    ...(hudRect ? [box(hudRect, 0)] : []),
  ];

  const tagBoxOf = (k: number, sample: LabelSample) => {
    const { dx, dy } = nudges[k];
    const { width, height } = tagSizes[k];
    return tagBox(Math.round(sample.x + dx), Math.round(sample.y), width, height, dy);
  };

  const collectObstacles = (samples: LabelSample[], covers: Box[]): Box[] => {
    const elements = [document.querySelector(".scene-hud"), document.querySelector(".term")];
    const shownTags = samples.flatMap((sample, k) => (state.shown[k] > VISIBLE_ALPHA ? [box(rectOf(tagBoxOf(k, sample)), TAG_PAD)] : []));
    return [box(panelRect), ...covers.map((cover) => box(rectOf(cover))), ...elements.flatMap((el) => (el ? [box(el.getBoundingClientRect())] : [])), ...shownTags];
  };

  const placeLabelCard = (k: number, el: HTMLElement, sample: LabelSample, obstacles: () => Box[]) => {
    const card = el.querySelector<HTMLElement>(".card");
    if (!card) return;
    let size = cardSizes.get(k);
    if (!size) {
      size = sizeOf(card);
      cardSizes.set(k, size);
    }
    const taken = obstacles();
    const spot = placeCard(sample.x, sample.y, size.width, size.height, taken, cardSpots.get(k));
    cardSpots.set(k, spot.key);
    card.style.left = `${spot.dx}px`;
    card.style.top = `${spot.dy}px`;
    const connector = el.querySelector<HTMLElement>(".card-link");
    if (connector) connector.style.cssText = connectorStyle(spot, size.width, size.height);
    taken.push(cardBox(sample.x, sample.y, spot, size.width, size.height));
  };

  const hiddenBehind = (k: number, sample: LabelSample, covers: Box[]) => {
    const tag = tagBoxOf(k, sample);
    const underPanel = tag.r > panelRect.left && sample.y > panelRect.top - PANEL_TOP_CLEARANCE;
    return underPanel || covers.some((cover) => overlap(tag, cover) > 0);
  };

  const updateNudges = (samples: LabelSample[]) => {
    const visible: TagSample[] = samples.flatMap((sample, k) => {
      if (sample.alpha <= VISIBLE_ALPHA) return [];
      const on = labelEls[k]?.hasAttribute("data-on") ? ON_PRIORITY : 0;
      const planet = labels[k].moon < 0 ? PLANET_PRIORITY : 0;
      return [{ k, x: sample.x, y: sample.y, ...tagSizes[k], priority: on + planet }];
    });
    const goals = nudgeTags(visible);
    labels.forEach((_, k) => {
      const goal = goals.get(k);
      const nudge = nudges[k];
      if (!goal) return;
      nudge.dx = goal.dx;
      nudge.dy += (goal.dy - nudge.dy) * NUDGE_EASING;
    });
  };

  const layoutLabels = () => {
    const samples = labels.map((_, k) => readLabel(out, k));
    const covers = coverBoxes();
    updateNudges(samples);
    let obstacles: Box[] | null = null;
    const lazyObstacles = () => {
      obstacles ??= collectObstacles(samples, covers);
      return obstacles;
    };
    let shownChanged = false;
    const discs: Disc[] = [];
    labels.forEach((label, k) => {
      const el = labelEls[k];
      const sample = samples[k];
      const alpha = hiddenBehind(k, sample, covers) ? 0 : sample.alpha;
      if (alpha > VISIBLE_ALPHA) discs.push(discOf(label, sample));
      if (!el || (alpha === 0 && state.shown[k] === 0)) return;
      el.style.transform = `translate3d(${Math.round(sample.x)}px,${Math.round(sample.y)}px,0)`;
      tags[k]?.style.setProperty("translate", `${Math.round(nudges[k].dx)}px ${Math.round(nudges[k].dy)}px`);
      const cardOpen = label.card && alpha > VISIBLE_ALPHA && (el.hasAttribute("data-on") || el.matches(":hover"));
      if (cardOpen) placeLabelCard(k, el, sample, lazyObstacles);
      else cardSizes.delete(k);
      el.style.opacity = String(alpha);
      el.style.visibility = alpha > VISIBLE_ALPHA ? "visible" : "hidden";
      el.classList.toggle("live", alpha > 0);
      if ((alpha === 0) !== (state.shown[k] === 0)) shownChanged = true;
      state.shown[k] = alpha;
    });
    state.discs = discs;
    if (shownChanged) onLabelsShown();
  };

  const addPlanetDisc = (telemetry: Telemetry) => {
    const { x, y, radius } = telemetry.planet;
    if (radius > 0 && state.current.link >= 0) state.discs.push({ target: { link: state.current.link, moon: -1 }, x, y, radius });
  };

  const rightLimit = () => openFlyout()?.getBoundingClientRect().left ?? panelRect.left;

  const switchLock = (link: number, telemetry: Telemetry) => {
    if (!ring) return;
    lockShown = link;
    if (link >= 0) {
      ring.dataset.link = String(link);
      ring.querySelectorAll<HTMLElement>(".sector").forEach((card) => card.toggleAttribute("data-on", card.dataset.for === String(link)));
    }
    ring.toggleAttribute("data-on", link >= 0);
    sector = sectorPlace(telemetry.planet.x, telemetry.planet.radius, rightLimit());
    ring.toggleAttribute("data-right", sector.x > 0);
    sectorDy = NaN;
  };

  const sectorHeight = (card: HTMLElement, link: number, width: number) => {
    const key = `${link}:${width}`;
    let height = sectorHeights.get(key);
    if (height === undefined) {
      height = card.offsetHeight;
      sectorHeights.set(key, height);
    }
    return height;
  };

  const followLock = (link: number, telemetry: Telemetry) => {
    if (!ring) return;
    const { x, y, radius } = telemetry.planet;
    const size = Math.round(radius * RING_SCALE);
    ring.style.transform = `translate3d(${Math.round(x - size / 2)}px,${Math.round(y - size / 2)}px,0)`;
    if (size !== ringSize) {
      ringSize = size;
      ring.style.width = `${size}px`;
      ring.style.height = `${size}px`;
    }
    const card = ring.querySelector<HTMLElement>(`.sector[data-for="${link}"]`);
    if (!card) return;
    const width = Math.round(sector.width);
    card.style.left = `${Math.round(size / 2 + sector.x)}px`;
    card.style.width = `${width}px`;
    const goal = sectorShift(x + sector.x, y, sectorHeight(card, link, width), { hud: hudRect, term: termRect });
    sectorDy = Number.isNaN(sectorDy) ? goal : sectorDy + (goal - sectorDy) * DY_EASING;
    ring.style.setProperty("--dy", `${Math.round(sectorDy)}px`);
  };

  const layoutLock = (telemetry: Telemetry) => {
    const aimed = aimedLink(telemetry.planet.radius, state.current.link, state.current.moon);
    const link = lockedLink(aimed, lockShown, telemetry.warp);
    if (link !== lockShown) switchLock(link, telemetry);
    if (link >= 0) followLock(link, telemetry);
  };

  const render = (now: number) => {
    try {
      space.frame(now, out);
      return !space.is_lost();
    } catch (e) {
      console.warn("space frame failed:", e);
      return false;
    }
  };

  const tick = (now: number) => {
    if (budget.sample(now)) resizePending = true;
    if (resizePending) resize();
    if (!render(now)) {
      stop();
      onLost();
      return;
    }
    raf = requestAnimationFrame(tick);
    layoutLabels();
    const telemetry = readTelemetry(out, labels.length);
    hud.current?.update(now, { telemetry, blip: (i) => readBlip(out, labels.length, i) });
    layoutLock(telemetry);
    addPlanetDisc(telemetry);
    onFrame();
  };

  const start = () => {
    resize();
    raf = requestAnimationFrame(tick);
    addEventListener("resize", requestResize);
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", requestResize);
  };

  return { start, stop };
}

function rectOf(b: Box) {
  return { left: b.l, top: b.t, right: b.r, bottom: b.b };
}

function discOf(label: Label, sample: LabelSample): Disc {
  const radius = label.moon < 0 ? sample.radius * GALAXY_HIT_SCALE : sample.radius;
  return { target: { link: label.link, moon: label.moon }, x: sample.x, y: sample.y, radius };
}
