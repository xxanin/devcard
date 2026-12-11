"use client";

import { useEffect, useRef, useState } from "react";

const CUT = 24;
const BRACKET_INSET = 8.5;
const BRACKET_ARM = 12;

type Size = { width: number; height: number };

function outline({ width, height }: Size) {
  return `M.5 .5H${width - CUT}L${width - 0.5} ${CUT}V${height - 0.5}H${CUT}L.5 ${height - CUT}Z`;
}

function brackets({ width, height }: Size) {
  const near = BRACKET_INSET;
  const far = BRACKET_INSET + BRACKET_ARM;
  return `M${near} ${far}V${near}H${far}M${width - near} ${height - far}V${height - near}H${width - far}`;
}

export function Frame() {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size | null>(null);

  useEffect(() => {
    const host = svg.current?.parentElement;
    if (!host) return;
    const observer = new ResizeObserver(() => setSize({ width: host.offsetWidth, height: host.offsetHeight }));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  return (
    <svg ref={svg} className="plate frame" width={size?.width ?? 0} height={size?.height ?? 0} aria-hidden>
      {size && (
        <>
          <path className="edge" d={outline(size)} />
          <path className="trace" d={outline(size)} pathLength={1} />
          <path className="bracket" d={brackets(size)} />
        </>
      )}
    </svg>
  );
}
