import type { RefObject } from "react";

import type { HudApi } from "../hud/hud";
import { box, cardBox, connectorStyle, placeCard, type Box } from "../utils/card-placement";
import { frameBuffer, readBlip, readLabel, readTelemetry, type LabelSample, type Telemetry } from "../utils/engine-frame";
import type { Space } from "../utils/engine-loader";
import { aimedLink, DY_EASING, lockedLink, RING_SCALE, SECTOR_MAX_WIDTH, sectorPlace, sectorShift, type SectorPlace } from "../utils/sector-placement";
import { labels } from "../utils/targets";
import type { SessionState } from "./session-state";

const SIDE_PANEL_QUERY = "(min-width: 800px), (max-height: 500px)";
const PANEL_OVERLAP = 96;
const FLYOUT_QUERY = "(min-width: 800px) and (min-height: 761px)";
const MAX_DPR = 2;
const PIXEL_BUDGET = 3.5e6;
const VISIBLE_ALPHA = 0.02;
const TAG_WIDTH = 120;
const PANEL_TOP_CLEARANCE = 24;
const TAG_PAD = 4;
const NO_LOCK = -2;

type Deps = {
  space: Space;
  canvas: HTMLCanvasElement;
  panel: HTMLElement;
  labelEls: (HTMLElement | null)[];
  ring: HTMLElement | null;
  hud: RefObject<HudApi | null>;
  state: SessionState;
  onLabelsShown(): void;
};

export function createFrameLoop({ space, canvas, panel, labelEls, ring, hud, state, onLabelsShown }: Deps) {
  const list = panel.querySelector<HTMLElement>(":scope > ul")!;
  const out = frameBuffer(labels.length, space.blip_count());
  const cardSpots = new Map<number, string>();
  const flyoutMedia = matchMedia(FLYOUT_QUERY);
  const sidePanelMedia = matchMedia(SIDE_PANEL_QUERY);
  let panelRect = panel.getBoundingClientRect();
  let flyoutLayout = flyoutMedia.matches;
  let lockShown = NO_LOCK;
  let sector: SectorPlace = { x: 0, width: SECTOR_MAX_WIDTH };
  let sectorDy = NaN;
  let raf = 0;

  const sceneHeight = (wide: boolean) => (wide ? innerHeight : Math.min(innerHeight, panel.offsetTop + PANEL_OVERLAP));

  const resize = () => {
    const width = innerWidth;
    const wide = sidePanelMedia.matches;
    const height = sceneHeight(wide);
    canvas.style.height = wide ? "" : `${height}px`;
    const dpr = Math.min(devicePixelRatio, MAX_DPR, Math.sqrt(PIXEL_BUDGET / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    panelRect = panel.getBoundingClientRect();
    flyoutLayout = flyoutMedia.matches;
    const panelShare = wide ? (width - panelRect.left) / width : 0;
    space.resize(canvas.width, canvas.height, canvas.width / width, panelShare);
  };

  const flyoutOpen = () => flyoutLayout && !!list.querySelector(":scope > li[data-open]");

  const collectObstacles = (): Box[] => {
    const elements = [
      flyoutLayout ? list.querySelector(":scope > li[data-open] > ul") : null,
      ring?.hasAttribute("data-on") ? ring.querySelector(`.sector[data-for="${ring.dataset.link}"]`) : null,
      document.querySelector(".scene-hud"),
      document.querySelector(".term"),
    ];
    const tags = labelEls.flatMap((el, k) => (el && state.shown[k] > VISIBLE_ALPHA ? [box(el.querySelector("span")!.getBoundingClientRect(), TAG_PAD)] : []));
    return [box(panelRect), ...elements.flatMap((el) => (el ? [box(el.getBoundingClientRect())] : [])), ...tags];
  };

  const placeLabelCard = (k: number, el: HTMLElement, sample: LabelSample, obstacles: () => Box[]) => {
    const card = el.querySelector<HTMLElement>(".card");
    if (!card) return;
    const taken = obstacles();
    const spot = placeCard(sample.x, sample.y, card.offsetWidth, card.offsetHeight, taken, cardSpots.get(k));
    cardSpots.set(k, spot.key);
    card.style.left = `${spot.dx}px`;
    card.style.top = `${spot.dy}px`;
    const connector = el.querySelector<HTMLElement>(".card-link");
    if (connector) connector.style.cssText = connectorStyle(spot, card.offsetWidth, card.offsetHeight);
    const placed = cardBox(sample.x, sample.y, spot, card.offsetWidth, card.offsetHeight);
    taken.push(placed);
  };

  const layoutLabels = () => {
    let obstacles: Box[] | null = null;
    const lazyObstacles = () => {
      obstacles ??= collectObstacles();
      return obstacles;
    };
    let shownChanged = false;
    labels.forEach((label, k) => {
      const el = labelEls[k];
      const sample = readLabel(out, k);
      const behindPanel = sample.x + TAG_WIDTH > panelRect.left && sample.y > panelRect.top - PANEL_TOP_CLEARANCE;
      const alpha = behindPanel ? 0 : sample.alpha;
      if (!el || (alpha === 0 && state.shown[k] === 0)) return;
      el.style.transform = `translate3d(${sample.x}px,${sample.y}px,0)`;
      const cardOpen = label.card && alpha > VISIBLE_ALPHA && (el.hasAttribute("data-on") || el.matches(":hover"));
      if (cardOpen) placeLabelCard(k, el, sample, lazyObstacles);
      el.style.opacity = String(alpha);
      el.style.visibility = alpha > VISIBLE_ALPHA ? "visible" : "hidden";
      if ((alpha === 0) !== (state.shown[k] === 0)) shownChanged = true;
      state.shown[k] = alpha;
    });
    if (shownChanged) onLabelsShown();
  };

  const switchLock = (link: number, telemetry: Telemetry) => {
    if (!ring) return;
    lockShown = link;
    if (link >= 0) ring.dataset.link = String(link);
    ring.toggleAttribute("data-on", link >= 0);
    sector = sectorPlace(telemetry.planet.x, telemetry.planet.radius, panelRect.left, flyoutOpen());
    ring.toggleAttribute("data-right", sector.x > 0);
    sectorDy = NaN;
  };

  const followLock = (link: number, telemetry: Telemetry) => {
    if (!ring) return;
    const { x, y, radius } = telemetry.planet;
    const size = Math.round(radius * RING_SCALE);
    ring.style.transform = `translate3d(${Math.round(x - size / 2)}px,${Math.round(y - size / 2)}px,0)`;
    ring.style.width = `${size}px`;
    ring.style.height = `${size}px`;
    const card = ring.querySelector<HTMLElement>(`.sector[data-for="${link}"]`);
    if (!card) return;
    card.style.left = `${Math.round(size / 2 + sector.x)}px`;
    card.style.width = `${Math.round(sector.width)}px`;
    const goal = sectorShift(x + sector.x, y, card.offsetHeight);
    sectorDy = Number.isNaN(sectorDy) ? goal : sectorDy + (goal - sectorDy) * DY_EASING;
    ring.style.setProperty("--dy", `${Math.round(sectorDy)}px`);
  };

  const layoutLock = (telemetry: Telemetry) => {
    const aimed = aimedLink(telemetry.planet.radius, state.current.link, state.current.moon);
    const link = lockedLink(aimed, lockShown, telemetry.warp);
    if (link !== lockShown) switchLock(link, telemetry);
    if (link >= 0) followLock(link, telemetry);
  };

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    space.frame(now, out);
    layoutLabels();
    const telemetry = readTelemetry(out, labels.length);
    hud.current?.update(now, { telemetry, blip: (i) => readBlip(out, labels.length, i) });
    layoutLock(telemetry);
  };

  const start = () => {
    resize();
    raf = requestAnimationFrame(tick);
    addEventListener("resize", resize);
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", resize);
  };

  return { start, stop };
}
