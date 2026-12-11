import type { CSSProperties } from "react";

const MOUTH_BARS = 7;
const MOUTH_LEFT = 40;
const MOUTH_STEP = 6;

export function ControlFace() {
  return (
    <svg className="call-face-art" viewBox="0 0 120 140" aria-hidden>
      <path className="hex" d="M60 6L110 34V106L60 134L10 106V34Z" />
      <path className="hex inner" d="M60 20L98 42V98L60 120L22 98V42Z" />
      <path className="brow" d="M30 48H52M68 48H90" />
      <rect className="eye" x="33" y="56" width="18" height="4" />
      <rect className="eye" x="69" y="56" width="18" height="4" />
      <path className="nose" d="M60 64V78H55" />
      <g className="mouth">
        {Array.from({ length: MOUTH_BARS }, (_, i) => (
          <rect key={i} x={MOUTH_LEFT + i * MOUTH_STEP} y="86" width="3" height="10" style={{ "--i": i } as CSSProperties} />
        ))}
      </g>
      <path className="tick" d="M10 70H18M102 70H110" />
    </svg>
  );
}
