import type { Disc } from "../utils/scene-hit";
import { HOME, labels, type Target } from "../utils/targets";

export type SessionState = { current: Target; pinned: Target; shown: Float32Array; discs: Disc[] };

export function createSessionState(): SessionState {
  return { current: HOME, pinned: HOME, shown: new Float32Array(labels.length), discs: [] };
}
