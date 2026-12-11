export type Space = {
  resize(width: number, height: number, dpr: number, panel: number): void;
  focus(link: number, moon: number): void;
  intro(): void;
  frame(now: number, out: Float64Array): boolean;
  blip_count(): number;
  reveal(link: number): void;
};

type Engine = { start(canvas: HTMLCanvasElement, moons: Uint32Array, style: Uint8Array, rogue: Uint8Array): Promise<Space> };

const ENGINE_URL = "/space/space.js";
const FONTS = ['400 1em "Plex Mono"', '500 1em "Plex Mono"', '500 1em "Plex Condensed"'];
export const LOAD_STEPS = 4;

let loading: Promise<Engine> | undefined;
let loaded = 0;
let onProgress: ((done: number) => void) | undefined;

export const loadedSteps = () => loaded;

export function watchProgress(listener: ((done: number) => void) | undefined) {
  onProgress = listener;
}

function counted<T>(promise: Promise<T>) {
  return promise.then((value) => {
    loaded += 1;
    onProgress?.(loaded);
    return value;
  });
}

function loadStylesheet() {
  return new Promise((onload, onerror) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `/space.css?v=${process.env.BUILD_STAMP}`, onload, onerror });
    document.head.append(link);
  });
}

async function loadEngine() {
  const module = await counted(import(/* webpackIgnore: true */ /* turbopackIgnore: true */ ENGINE_URL));
  await module.default();
  return module as Engine;
}

export function loadSpace() {
  if (!loading) {
    const fonts = () => counted(Promise.all(FONTS.map((font) => document.fonts.load(font))).catch(() => {}));
    loading = Promise.all([counted(loadStylesheet()).then(fonts), loadEngine()]).then(([, engine]) => engine);
    loading.catch(() => {
      loading = undefined;
    });
  }
  return loading;
}
