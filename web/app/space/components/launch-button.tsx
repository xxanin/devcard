import { LOAD_STEPS, loadSpace } from "../utils/engine-loader";

interface Props {
  loading: boolean;
  progress: number;
  onLaunch(): void;
}

function percent(progress: number) {
  return Math.round((Math.min(progress, LOAD_STEPS) / LOAD_STEPS) * 100);
}

export function LaunchButton({ loading, progress, onLaunch }: Props) {
  return (
    <button onPointerEnter={() => loadSpace().catch(() => {})} onClick={onLaunch} disabled={loading}>
      {loading ? `Connecting… ${percent(progress)}%` : "Click me!"}
    </button>
  );
}
