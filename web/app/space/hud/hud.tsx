"use client";

import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";

import { call } from "@/app/data/call.config";
import { profile } from "@/app/data/profile";

import type { Blip, Telemetry } from "../utils/engine-frame";
import { pad2 } from "../utils/format";
import { blipTransform, conePath, RADAR_RADIUS } from "../utils/radar";
import { decodeText, typeOn } from "../utils/scramble";
import { setSfx, sfx, sfxEnabled } from "../utils/sfx";
import { hudMode, isTravelling, proximity, signalStrength } from "../utils/signal";
import { brief, frequency, targetName } from "../utils/targets";
import { BlipShape } from "./blip-shape";
import { useGpuName } from "./use-gpu-name";
import { useDragTune } from "./use-drag-tune";
import { useHudClock } from "./use-hud-clock";
import { usePointerEnergy } from "./use-pointer-energy";

export type HudFrame = { telemetry: Telemetry; blip(i: number): Blip };

export type HudApi = {
  tune(link: number, moon: number): void;
  say(text: string): void;
  freeTune(value: number, absolute?: boolean): void;
  ping(): void;
  update(now: number, frame: HudFrame): void;
};

const BARS = 10;
const BAR_MIN_HEIGHT = 30;
const BAR_HEIGHT_RANGE = 70;
const BOOT_TEXT = 1400;
const BOOT_DIAL = 1850;
const WELCOME_DURATION = 6500;
const TYPE_DELAY = 200;
const TYPE_PER_CHAR = 12;
const DIAL_DURATION = 450;
const SLOW_UPDATE = 100;
const FPS_WINDOW = 500;
const ENERGY_DECAY = 0.82;
const HOT_WARP = 0.75;
const LIGHT_SPEED = 300;
const CONE_EPSILON = 0.002;
const HOT_BLIP = 4;
const FREE_TUNE_STEP = 0.01;
const FREE_TUNE_SETTLED = 330;
const MIN_FREQUENCY = 139;
const MAX_FREQUENCY = 143;
const SECRET_TOLERANCE = 0.005;
const CALL_DELAY = 450;
const RADAR_RINGS = [0.25, 0.5, 0.75, 1];
const BLIP_KINDS = profile.links.flatMap((link) => ["galaxy", "sun", "planet", ...(link.satellites ?? []).map(() => "moon")]);

interface Props {
  ref: Ref<HudApi>;
  visits: number;
  welcome?: string;
  onStep(dir: number): void;
  onCall(): void;
}

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

function restartAnimation(el: Element | null, className: string) {
  el?.classList.remove(className);
  void (el as HTMLElement | null)?.offsetWidth;
  el?.classList.add(className);
}

export function Hud({ ref, visits, welcome, onStep, onCall }: Props) {
  const target = useRef<HTMLElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const freq = useRef<HTMLElement>(null);
  const dragTune = useDragTune((steps) => (ref as { current: HudApi | null }).current?.freeTune(steps * FREE_TUNE_STEP));
  const status = useRef<HTMLElement>(null);
  const eta = useRef<HTMLElement>(null);
  const drive = useRef<HTMLElement>(null);
  const velocity = useRef<HTMLElement>(null);
  const range = useRef<HTMLElement>(null);
  const cone = useRef<SVGPathElement>(null);
  const clock = useRef<HTMLElement>(null);
  const gpu = useRef<HTMLElement>(null);
  const fps = useRef<HTMLElement>(null);
  const view = useRef<HTMLElement>(null);
  const uptime = useRef<HTMLElement>(null);
  const radar = useRef<SVGSVGElement>(null);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const blips = useRef<(SVGElement | null)[]>([]);
  const [sound, setSound] = useState(sfxEnabled);
  const [pings, setPings] = useState(0);
  const state = useRef({
    link: -1,
    text: "HOME",
    msg: profile.brief,
    msgAt: 0,
    textAt: 0,
    from: 0,
    to: frequency(-1, -1),
    dialAt: 0,
    slowAt: 0,
    coneHalf: 0,
    energy: 0,
    lit: -1,
    frames: 0,
    fpsAt: 0,
    scanning: false,
    calledAt: -1,
  });

  useHudClock({ clock, view, uptime });
  useGpuName(gpu);
  usePointerEnergy(state);

  useEffect(() => {
    const st = state.current;
    const now = performance.now();
    if (welcome) {
      st.msg = welcome;
      setTimeout(() => {
        if (st.msg === welcome) Object.assign(st, { msg: profile.brief, msgAt: performance.now() });
      }, WELCOME_DURATION);
    }
    Object.assign(st, { textAt: now + BOOT_TEXT, msgAt: now + BOOT_TEXT, dialAt: now + BOOT_DIAL, from: 0, fpsAt: now });
  }, [welcome]);

  const ping = () => {
    setPings((n) => n + 1);
    sfx.ping();
    restartAnimation(radar.current, "pinged");
    restartAnimation(document.querySelector(".labels"), "scanned");
  };

  const writeText = (el: HTMLElement | null, text: string) => {
    if (el && el.textContent !== text) el.textContent = text;
  };

  const updateReadouts = (now: number) => {
    const st = state.current;
    writeText(target.current, decodeText(st.text, now - st.textAt));
    writeText(message.current, typeOn(st.msg, Math.floor((now - st.msgAt - TYPE_DELAY) / TYPE_PER_CHAR)));
    const dial = Math.min(Math.max((now - st.dialAt) / DIAL_DURATION, 0), 1);
    writeText(freq.current, (st.from + (st.to - st.from) * easeOutCubic(dial)).toFixed(2).padStart(6, "0"));
    freq.current?.parentElement?.classList.toggle("tuning", dial > 0 && dial < 1);
  };

  const updateSignal = (now: number, mode: ReturnType<typeof hudMode>) => {
    const st = state.current;
    const sinceTune = now - st.dialAt;
    const closeness = proximity(st.to, call.frequency);
    st.energy *= ENERGY_DECAY;
    const strength = signalStrength({ mode, now, sinceTune, energy: st.energy, scanning: st.scanning, closeness });
    if (st.scanning && closeness === 1 && sinceTune > CALL_DELAY && st.calledAt !== st.dialAt) {
      st.calledAt = st.dialAt;
      onCall();
    }
    const lit = Math.round(strength * BARS);
    if (lit === st.lit) return;
    st.lit = lit;
    bars.current.forEach((bar, i) => bar?.classList.toggle("on", i < lit));
  };

  const updateStatus = (now: number, { telemetry, blip }: HudFrame) => {
    const st = state.current;
    const travelling = isTravelling(telemetry.eta, telemetry.warp);
    const mode = hudMode(travelling, st.link);
    if (status.current && status.current.dataset.mode !== mode) {
      if (mode === "locked") sfx.lock();
      status.current.dataset.mode = mode;
      status.current.textContent = mode.toUpperCase();
    }
    writeText(eta.current, travelling ? telemetry.eta.toFixed(2).padStart(5, "0") : "");
    drive.current?.style.setProperty("--v", telemetry.warp.toFixed(3));
    drive.current?.classList.toggle("hot", telemetry.warp > HOT_WARP);
    writeText(velocity.current, `${(telemetry.speed / LIGHT_SPEED).toFixed(3)} c`);
    writeText(range.current, Math.max(telemetry.range, 1).toExponential(2).toUpperCase());
    updateSignal(now, mode);

    if (now - st.fpsAt >= FPS_WINDOW) {
      writeText(fps.current, String(Math.round((st.frames * 1000) / (now - st.fpsAt))));
      st.frames = 0;
      st.fpsAt = now;
    }
    if (cone.current && Math.abs(telemetry.coneHalf - st.coneHalf) > CONE_EPSILON) {
      st.coneHalf = telemetry.coneHalf;
      cone.current.setAttribute("d", conePath(telemetry.coneHalf));
    }
    blips.current.forEach((el, i) => {
      const { x, y, kind } = blip(i);
      el?.setAttribute("transform", blipTransform(x, y));
      el?.classList.toggle("hot", kind >= HOT_BLIP);
      el?.classList.toggle("off", kind < 0);
    });
  };

  useImperativeHandle(ref, () => ({
    tune(link, moon) {
      const st = state.current;
      const now = performance.now();
      const shown = Number(freq.current?.textContent ?? st.to);
      const next = brief(link, moon);
      if (next !== st.msg) Object.assign(st, { msg: next, msgAt: now });
      Object.assign(st, { scanning: false, link, text: targetName(link, moon), textAt: now, from: shown, to: frequency(link, moon), dialAt: now });
    },

    freeTune(value, absolute) {
      const st = state.current;
      const now = performance.now();
      const wanted = absolute ? value : st.to + value;
      const tuned = Math.min(Math.max(Math.round(wanted * 100) / 100, MIN_FREQUENCY), MAX_FREQUENCY);
      const onSecret = Math.abs(tuned - call.frequency) < SECRET_TOLERANCE;
      Object.assign(st, { scanning: true, from: st.to, to: tuned, dialAt: now - FREE_TUNE_SETTLED, text: onSecret ? "?????" : "NO CARRIER", textAt: now });
      if (!onSecret) Object.assign(st, { msg: `Scanning ${tuned.toFixed(2)} · no carrier`, msgAt: now - TYPE_DELAY });
      sfx.type();
    },

    ping,

    say(text) {
      Object.assign(state.current, { msg: text, msgAt: performance.now() - TYPE_DELAY });
    },

    update(now, frame) {
      const st = state.current;
      st.frames += 1;
      updateReadouts(now);
      if (now - st.slowAt < SLOW_UPDATE) return;
      st.slowAt = now;
      updateStatus(now, frame);
    },
  }));

  const toggleSound = () => {
    setSfx(!sound);
    setSound(!sound);
    if (!sound) sfx.lock();
  };

  return (
    <>
      <section className="comms">
        <h2>
          Comms <span lang="ja">通信</span>
          <button type="button" className="snd" aria-pressed={sound} aria-label="UI sound" onClick={toggleSound}>
            SND {sound ? "ON" : "OFF"}
          </button>
          <b>PTT</b>
        </h2>
        <div className="tuner">
          <button type="button" className="arrow" aria-label="Previous target" onClick={() => onStep(-1)}>
            ◀
          </button>
          <div
            className="freq"
            title="Scroll, drag or Shift + ←/→ to tune"
            {...dragTune}
            onWheel={(e) => {
              e.preventDefault();
              (ref as { current: HudApi | null }).current?.freeTune(e.deltaY < 0 ? FREE_TUNE_STEP : -FREE_TUNE_STEP);
            }}
          >
            <span className="ghost">888.88</span>
            <span ref={freq}>000.00</span>
          </div>
          <button type="button" className="arrow" aria-label="Next target" onClick={() => onStep(1)}>
            ▶
          </button>
          <div className="bars">
            {Array.from({ length: BARS }, (_, i) => (
              <i
                key={i}
                style={{ height: `${BAR_MIN_HEIGHT + (i / (BARS - 1)) * BAR_HEIGHT_RANGE}%`, "--n": i } as CSSProperties}
                ref={(el) => {
                  bars.current[i] = el;
                }}
              />
            ))}
          </div>
        </div>
        <dl>
          <dt>
            TGT <span lang="ja">目標</span>
          </dt>
          <dd ref={target}>HOME</dd>
          <dt>
            VEL <span lang="ja">速度</span>
          </dt>
          <dd ref={velocity}>0.000 c</dd>
          <dt>
            RNG <span lang="ja">距離</span>
          </dt>
          <dd ref={range}>—</dd>
        </dl>
        <p className="brief" ref={message}>
          {profile.brief}
        </p>
      </section>
      <div className="sys" aria-hidden>
        <span ref={clock}>--:--:--</span>
        <span>REV {process.env.BUILD_REV}</span>
      </div>
      {createPortal(
        <div className="scene-hud" aria-hidden>
          <div className="drive">
            <span>DRIVE</span>
            <i ref={drive} />
          </div>
          <svg className="radar" viewBox="0 0 100 100" ref={radar} onClick={ping}>
            <title>Ping</title>
            {RADAR_RINGS.map((ring, i) => (
              <circle key={ring} cx="50" cy="50" r={ring * RADAR_RADIUS} style={{ "--n": i } as CSSProperties} />
            ))}
            <path className="cross" d="M50 4V96M4 50H96" />
            <path ref={cone} className="cone" d={conePath(0.5)} />
            {BLIP_KINDS.map((kind, i) => (
              <g
                key={i}
                className={kind}
                ref={(el) => {
                  blips.current[i] = el;
                }}
              >
                <BlipShape kind={kind} />
              </g>
            ))}
            <path className="self" d="M50 47.5L52 52H48Z" />
            {pings > 0 && <circle key={pings} className="ping" cx="50" cy="50" r={RADAR_RADIUS} />}
          </svg>
          <i className="sweep" />
          <div className="mode">
            <b ref={status} data-mode="standby">
              STANDBY
            </b>
            <span ref={eta} />
          </div>
          <dl className="telemetry">
            <dt>GPU</dt>
            <dd ref={gpu}>—</dd>
            <dt>FPS</dt>
            <dd ref={fps}>—</dd>
            <dt>VIEW</dt>
            <dd ref={view}>—</dd>
            <dt>T+</dt>
            <dd ref={uptime}>00:00:00</dd>
            <dt>CORE</dt>
            <dd>RUST → WASM</dd>
            {visits > 1 && (
              <>
                <dt>VISIT</dt>
                <dd>{pad2(visits)}</dd>
              </>
            )}
          </dl>
        </div>,
        document.body,
      )}
    </>
  );
}
