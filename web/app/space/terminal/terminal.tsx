"use client";

import { useEffect, useRef, useState, type AnimationEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import { sfx } from "../utils/sfx";
import { COMMANDS, destinations, runCommand, type Line, type TerminalApi } from "./commands";
import { complete, deleteWordBefore } from "./line-edit";

const MAX_LINES = 120;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const PROMPT = "operator@devcard:~$";
const GREETING: Line[] = [
  { kind: "ok", text: "DEVCARD TERMINAL v1.0 · secure shell to operator node" },
  { kind: "out", text: "type 'help' for commands · esc to close" },
];

interface Props {
  api: TerminalApi;
  onClose(): void;
}

export function Terminal({ api, onClose }: Props) {
  const [lines, setLines] = useState<Line[]>(GREETING);
  const [value, setValue] = useState("");
  const [closing, setClosing] = useState(false);
  const history = useRef<string[]>([]);
  const cursor = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight);
  }, [lines]);

  const close = () => {
    if (matchMedia(REDUCED_MOTION).matches) onClose();
    else setClosing(true);
  };

  const onAnimationEnd = (e: AnimationEvent<HTMLDivElement>) => {
    if (closing && e.target === e.currentTarget) onClose();
  };

  const append = (...more: Line[]) => setLines((all) => [...all, ...more].slice(-MAX_LINES));

  const submit = () => {
    if (value.trim()) history.current.push(value);
    cursor.current = history.current.length;
    sfx.type();
    const result = runCommand(value, api);
    setValue("");
    if (result.action === "close") return close();
    if (result.action === "clear") return setLines([]);
    append({ kind: "in", text: value }, ...result.lines);
  };

  const recall = (step: number) => {
    const entries = history.current;
    cursor.current = Math.max(0, Math.min(entries.length, cursor.current + step));
    setValue(entries[cursor.current] ?? "");
  };

  const tabComplete = () => {
    const result = complete(value, COMMANDS, destinations(api.found()).map((d) => d.name));
    if (!result) return;
    if ("value" in result) setValue(result.value);
    else append({ kind: "in", text: value }, { kind: "out", text: result.candidates.join("  ") });
  };

  const editWithControl = (key: string, el: HTMLInputElement) => {
    const caret = el.selectionStart ?? value.length;
    const moveCaret = (at: number) => requestAnimationFrame(() => el.setSelectionRange(at, at));
    switch (key) {
      case "p":
        return recall(-1);
      case "n":
        return recall(1);
      case "a":
        return moveCaret(0);
      case "e":
        return moveCaret(value.length);
      case "u":
        setValue(value.slice(caret));
        return moveCaret(0);
      case "k":
        return setValue(value.slice(0, caret));
      case "w": {
        const edit = deleteWordBefore(value, caret);
        setValue(edit.value);
        return moveCaret(edit.caret);
      }
      case "l":
        return setLines([]);
      case "c":
        append({ kind: "in", text: `${value}^C` });
        return setValue("");
    }
    return false;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const onlyCtrl = e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === "Escape") return close();
    if (onlyCtrl && editWithControl(e.key.toLowerCase(), e.currentTarget) !== false) return e.preventDefault();
    switch (e.key) {
      case "Enter":
        return submit();
      case "ArrowUp":
      case "ArrowDown":
        e.preventDefault();
        return recall(e.key === "ArrowUp" ? -1 : 1);
      case "Tab":
        e.preventDefault();
        return tabComplete();
    }
    if (e.key.length === 1) sfx.type();
  };

  return createPortal(
    <div className="term" data-closing={closing || undefined} onClick={() => input.current?.focus()} onAnimationEnd={onAnimationEnd}>
      <div className="term-head">
        <span>TERMINAL // 端末</span>
        <span>OPERATOR NODE · TTY1</span>
      </div>
      <div className="term-log" ref={log}>
        {lines.map((line, i) => (
          <p key={i} data-kind={line.kind}>
            {line.kind === "in" && <b>{PROMPT} </b>}
            {line.text}
          </p>
        ))}
        <label className="term-line">
          <b>{PROMPT}</b>
          <input ref={input} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={onKeyDown} spellCheck={false} autoComplete="off" aria-label="Command" />
        </label>
      </div>
    </div>,
    document.body,
  );
}
