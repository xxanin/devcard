"use client";

import type { RefObject } from "react";
import { createPortal } from "react-dom";

import { labels } from "../utils/targets";
import { SceneLabel } from "./scene-label";

interface Props {
  elements: RefObject<(HTMLElement | null)[]>;
}

export function SceneLabels({ elements }: Props) {
  return createPortal(
    <div className="labels" aria-hidden>
      {labels.map((label, k) => (
        <SceneLabel
          key={`${label.link}-${label.moon}`}
          label={label}
          ref={(el) => {
            elements.current[k] = el;
          }}
        />
      ))}
    </div>,
    document.body,
  );
}
