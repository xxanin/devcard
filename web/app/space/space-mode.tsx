"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";

import { Call } from "./call/call";
import { DisconnectButton } from "./components/disconnect-button";
import { KillBanner } from "./components/kill-banner";
import { LaunchButton } from "./components/launch-button";
import { PanelPlates } from "./components/panel-plates";
import { SceneLabels } from "./components/scene-labels";
import { SectorCards } from "./components/sector-cards";
import { TerminalButton } from "./components/terminal-button";
import { Hud, type HudApi } from "./hud/hud";
import { useReticle } from "./session/use-reticle";
import { useSpaceSession } from "./session/use-space-session";
import type { TerminalApi } from "./terminal/commands";
import { Terminal } from "./terminal/terminal";
import { loadedSteps, loadSpace, LOAD_STEPS, watchProgress, type Space } from "./utils/engine-loader";
import { pad2 } from "./utils/format";
import { prefersReducedMotion } from "./utils/reduced-motion";
import { loadSfx, resumeSfx, sfx } from "./utils/sfx";
import { countVisit, rememberSpace, secretFound } from "./utils/storage";
import { moonCounts, moonStyle, rogueMask, SECRET_LINK } from "./utils/targets";
import { transition } from "./utils/view-transition";

type Mode = "plain" | "loading" | "space" | "nogpu";

const IDLE_FALLBACK = 2000;

function welcomeLine(visits: number) {
  return visits > 1 ? `Visit ${pad2(visits)} · welcome back` : undefined;
}

function hasWebGpu() {
  return "gpu" in navigator;
}

function whenIdle(run: () => void) {
  if ("requestIdleCallback" in window) requestIdleCallback(run);
  else setTimeout(run, IDLE_FALLBACK);
}

function createCanvas() {
  const canvas = Object.assign(document.createElement("canvas"), { id: "space" });
  document.body.prepend(canvas);
  return canvas;
}

export function SpaceMode() {
  const [mode, setMode] = useState<Mode>("plain");
  const [progress, setProgress] = useState(0);
  const [calling, setCalling] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [visits, setVisits] = useState(0);
  const [generation, setGeneration] = useState(0);
  const rebuilt = useRef(false);
  const lostHandler = useRef(() => {});
  const onLost = useCallback(() => lostHandler.current(), []);
  const space = useRef<Space | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const labelEls = useRef<(HTMLElement | null)[]>([]);
  const hud = useRef<HudApi>(null);
  const reticle = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const stepper = useRef<((step: number) => void) | undefined>(undefined);
  const terminalApi = useRef<TerminalApi | null>(null);
  const found = useRef(false);
  const openTerminal = useCallback(() => setTerminalOpen(true), []);
  const active = mode === "space";

  useReticle(active, reticle);
  useSpaceSession({ active, generation, space, canvas, labelEls, ring, hud, found, stepper, terminalApi, openTerminal, onLost });

  useEffect(() => {
    lostHandler.current = recover;
  });

  async function startEngine() {
    const engine = await loadSpace();
    if (space.current || !hasWebGpu()) return;
    canvas.current ??= createCanvas();
    space.current = await engine.start(canvas.current, moonCounts(), moonStyle(), rogueMask());
    space.current.set_calm(prefersReducedMotion());
    if (found.current) space.current.reveal(SECRET_LINK);
  }

  function fallBack() {
    rememberSpace(false);
    const html = document.documentElement;
    html.classList.remove("space", "returning");
    history.replaceState(history.state, "", location.pathname);
    setTerminalOpen(false);
    setCalling(false);
    setMode("nogpu");
  }

  async function recover() {
    space.current = null;
    if (!rebuilt.current) {
      rebuilt.current = true;
      try {
        await startEngine();
      } catch (e) {
        console.warn("space engine rebuild failed:", e);
      }
      if (space.current) {
        setGeneration((n) => n + 1);
        return;
      }
    }
    fallBack();
  }

  function showSpace() {
    const html = document.documentElement;
    html.classList.add("space");
    html.classList.remove("returning");
    flushSync(() => setMode("space"));
  }

  async function enter(instantly = false) {
    rememberSpace(true);
    loadSfx();
    resumeSfx();
    setMode("loading");
    setProgress(loadedSteps());
    watchProgress(setProgress);
    try {
      await startEngine();
      setProgress(LOAD_STEPS);
    } catch (e) {
      console.warn("space mode unavailable:", e);
    }
    watchProgress(undefined);
    if (!space.current) return fallBack();
    space.current.intro();
    if (instantly) {
      showSpace();
      document.addEventListener("pointerdown", resumeSfx, { once: true });
    } else transition(showSpace);
    sfx.boot();
  }

  function exit() {
    rememberSpace(false);
    sfx.off();
    transition(() => {
      document.documentElement.classList.remove("space");
      history.replaceState(history.state, "", location.pathname);
      flushSync(() => setMode("plain"));
    });
  }

  useEffect(() => {
    setVisits(countVisit());
    found.current = secretFound();
    if (!hasWebGpu()) {
      document.documentElement.classList.remove("returning");
      setMode("nogpu");
    } else if (document.documentElement.classList.contains("returning")) enter(true);
    else whenIdle(() => loadSpace().catch(() => {}));
  }, []);

  if (mode === "nogpu") return <p className="nogpu">Space mode needs WebGPU, and this browser doesn&apos;t have it.</p>;
  if (!active) return <LaunchButton loading={mode === "loading"} progress={progress} onLaunch={() => enter()} />;

  return (
    <>
      <PanelPlates />
      <Hud ref={hud} visits={visits} welcome={welcomeLine(visits)} onStep={(step) => stepper.current?.(step)} onCall={() => setCalling(true)} />
      <DisconnectButton onClick={exit} />
      <KillBanner />
      {calling && <Call onEnd={() => setCalling(false)} />}
      {!terminalOpen && <TerminalButton onClick={openTerminal} />}
      {terminalOpen && terminalApi.current && <Terminal api={terminalApi.current} onClose={() => setTerminalOpen(false)} />}
      <SectorCards ref={ring} />
      {createPortal(<div className="reticle" ref={reticle} aria-hidden />, document.body)}
      <SceneLabels elements={labelEls} />
    </>
  );
}
