"use client";

import { createPortal } from "react-dom";

interface Props {
  onClick(): void;
}

export function TerminalButton({ onClick }: Props) {
  return createPortal(
    <button className="term-btn" onClick={onClick} aria-label="Open terminal">
      Terminal <b>/</b>
    </button>,
    document.body,
  );
}
