"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";

import { call } from "@/app/data/call.config";

import { playFile, sfx } from "../utils/sfx";
import { GLITCH_LEVEL, MELTDOWN_LEVEL, lines, portraitFor, visibleText } from "./call-lines";
import { ControlFace } from "./control-face";

type Phase = "ring" | "tune" | "open" | "close";

const SECOND_RING = 800;
const TUNE_AT = 1600;
const OPEN_AT = 2400;
const DIAL_DURATION = 650;
const DIAL_TICK = 30;
const TYPE_INTERVAL = 24;
const TYPE_SOUND_EVERY = 3;
const HANGUP_DURATION = 620;
const METER_BARS = 9;

interface Props {
  onEnd(): void;
}

export function Call({ onEnd }: Props) {
  const [phase, setPhase] = useState<Phase>("ring");
  const [dial, setDial] = useState(0);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(0);
  const [, setFlicker] = useState(0);
  const typedRef = useRef(0);
  const closing = useRef(false);
  const line = lines[index];

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setPhase("close");
    sfx.hangup();
    setTimeout(onEnd, HANGUP_DURATION);
  }, [onEnd]);

  const hangUp = (e: MouseEvent) => {
    e.stopPropagation();
    close();
  };

  const advance = useCallback(() => {
    if (phase !== "open") return;
    if (typedRef.current < line.text.length) {
      typedRef.current = line.text.length;
      setTyped(line.text.length);
      return;
    }
    if (index === lines.length - 1) return close();
    if (lines[index + 1].level >= GLITCH_LEVEL) sfx.glitch();
    typedRef.current = 0;
    setTyped(0);
    setIndex(index + 1);
  }, [phase, line, index, close]);

  useEffect(() => {
    const synthRing = () => {
      sfx.ring();
      return window.setTimeout(() => sfx.ring(), SECOND_RING);
    };
    let again = 0;
    const startSynthRing = () => {
      again = synthRing();
    };
    const ringFile = call.ring ? playFile(call.ring, startSynthRing) : null;
    if (!call.ring) startSynthRing();
    const tune = setTimeout(() => {
      setPhase("tune");
      sfx.connect();
    }, TUNE_AT);
    const open = setTimeout(() => setPhase("open"), OPEN_AT);
    return () => {
      clearTimeout(again);
      ringFile?.stop();
      clearTimeout(tune);
      clearTimeout(open);
    };
  }, []);

  useEffect(() => {
    if (phase !== "tune") return;
    const start = performance.now();
    const timer = setInterval(() => {
      const progress = Math.min((performance.now() - start) / DIAL_DURATION, 1);
      setDial(call.frequency * (1 - (1 - progress) ** 3));
      if (progress === 1) clearInterval(timer);
    }, DIAL_TICK);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "open") return;
    const timer = setInterval(() => {
      if (typedRef.current >= line.text.length) {
        if (line.level >= MELTDOWN_LEVEL) setFlicker((n) => n + 1);
        return;
      }
      typedRef.current += 1;
      if (typedRef.current % TYPE_SOUND_EVERY === 0) sfx.type();
      setTyped(typedRef.current);
    }, TYPE_INTERVAL / (line.speed ?? 1));
    return () => clearInterval(timer);
  }, [phase, line]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "Enter" || e.key === " ") advance();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [advance, close]);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("meltdown", phase === "open" && line.level >= MELTDOWN_LEVEL);
    return () => html.classList.remove("meltdown");
  }, [phase, line]);

  const open = phase === "open";
  const talking = open && typed < line.text.length;
  const portrait = portraitFor(line, open);
  const dialValue = phase === "tune" ? dial : call.frequency;

  return createPortal(
    <div className="call" data-phase={phase} data-level={open ? line.level : 0} role="dialog" aria-label="Incoming transmission">
      {phase === "ring" ? (
        <div className="call-ring">
          <b>CALL</b>
          <span>{call.frequency.toFixed(2)}</span>
        </div>
      ) : (
        <div className="call-frame" onClick={advance}>
          <div className="call-stage">
            <div className="call-box">
              <i className="tk tl" />
              <i className="tk tr" />
              <i className="tk bl" />
              <i className="tk br" />
            </div>
            <figure className={talking ? "call-face left talking" : "call-face left"}>
              {portrait ? <img className="call-face-art photo" src={portrait} alt="" /> : <ControlFace />}
              <i className="static" />
              <figcaption>{call.name}</figcaption>
            </figure>
            <div className="call-console">
              <span className="call-ptt">PTT</span>
              <div className="call-meter" data-on={talking || undefined}>
                {Array.from({ length: METER_BARS }, (_, i) => (
                  <span key={i} style={{ "--i": i } as CSSProperties} />
                ))}
              </div>
              <b className="call-digits">
                <i>888.88</i>
                {dialValue.toFixed(2).padStart(6, "0")}
              </b>
              <span className="call-mem">▼ MEM</span>
              <span className="call-tune">◀ TUNE ▶</span>
            </div>
            <figure className="call-face right you">
              <span>NO VIDEO</span>
              <i className="static" />
              <figcaption>YOU</figcaption>
            </figure>
          </div>
          <div className="call-text">
            <p>{visibleText(line, typed, talking)}</p>
          </div>
          <div className="call-foot">
            <span>
              {call.name} · {index + 1}/{lines.length}
            </span>
            <span>
              <span className="keys">SPACE ▸ NEXT · ESC ▸ </span>
              <span className="touch">TAP ▸ NEXT · </span>
              <button type="button" className="call-hangup" onClick={hangUp}>
                HANG UP
              </button>
            </span>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
