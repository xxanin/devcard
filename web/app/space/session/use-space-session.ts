import { useEffect, type RefObject } from "react";

import type { HudApi } from "../hud/hud";
import type { TerminalApi } from "../terminal/commands";
import type { Space } from "../utils/engine-loader";
import { createFrameLoop } from "./frame-loop";
import { createNavigation } from "./navigation";
import { createSessionState } from "./session-state";

type Refs = {
  active: boolean;
  space: RefObject<Space | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  labelEls: RefObject<(HTMLElement | null)[]>;
  ring: RefObject<HTMLDivElement | null>;
  hud: RefObject<HudApi | null>;
  found: RefObject<boolean>;
  stepper: RefObject<((step: number) => void) | undefined>;
  terminalApi: RefObject<TerminalApi | null>;
  openTerminal(): void;
};

export function useSpaceSession({ active, space, canvas, labelEls, ring, hud, found, stepper, terminalApi, openTerminal }: Refs) {
  useEffect(() => {
    const engine = space.current;
    const surface = canvas.current;
    if (!active || !engine || !surface) return;
    const panel = document.querySelector("main")!;
    const state = createSessionState();
    const navigation = createNavigation({ space: engine, canvas: surface, panel, labelEls: labelEls.current, state, hud, found, openTerminal });
    const loop = createFrameLoop({ space: engine, canvas: surface, panel, labelEls: labelEls.current, ring: ring.current, hud, state, onLabelsShown: navigation.markLabels });
    stepper.current = navigation.tune;
    terminalApi.current = {
      warp: navigation.warp,
      tune: (frequency) => hud.current?.freeTune(frequency, true),
      ping: () => hud.current?.ping(),
      found: () => found.current,
    };
    navigation.attach();
    loop.start();
    return () => {
      navigation.detach();
      loop.stop();
      stepper.current = undefined;
      engine.focus(-1, -1);
    };
  }, [active, space, canvas, labelEls, ring, hud, found, stepper, terminalApi, openTerminal]);
}
