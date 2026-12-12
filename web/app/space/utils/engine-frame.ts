const LABEL_STRIDE = 4;
const BLIP_STRIDE = 3;
const TELEMETRY_LENGTH = 8;

export type LabelSample = { x: number; y: number; alpha: number; radius: number };
export type Blip = { x: number; y: number; kind: number };
export type Telemetry = {
  speed: number;
  range: number;
  eta: number;
  warp: number;
  coneHalf: number;
  planet: { x: number; y: number; radius: number };
};

export function frameBuffer(labelCount: number, blipCount: number) {
  return new Float64Array(labelCount * LABEL_STRIDE + TELEMETRY_LENGTH + blipCount * BLIP_STRIDE);
}

export function readLabel(out: Float64Array, k: number): LabelSample {
  const at = k * LABEL_STRIDE;
  return { x: out[at], y: out[at + 1], alpha: out[at + 2], radius: out[at + 3] };
}

export function readTelemetry(out: Float64Array, labelCount: number): Telemetry {
  const at = labelCount * LABEL_STRIDE;
  return {
    speed: out[at],
    range: out[at + 1],
    eta: out[at + 2],
    warp: out[at + 3],
    coneHalf: out[at + 4],
    planet: { x: out[at + 5], y: out[at + 6], radius: out[at + 7] },
  };
}

export function readBlip(out: Float64Array, labelCount: number, i: number): Blip {
  const at = labelCount * LABEL_STRIDE + TELEMETRY_LENGTH + i * BLIP_STRIDE;
  return { x: out[at], y: out[at + 1], kind: out[at + 2] };
}
