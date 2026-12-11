export type Space = {
  resize(width: number, height: number, dpr: number, panel: number): void;
  focus(link: number, moon: number): void;
  intro(): void;
  frame(now: number, out: Float64Array): void;
  is_lost(): boolean;
  set_calm(on: boolean): void;
  blip_count(): number;
  reveal(link: number): void;
};

type Engine = { start(canvas: HTMLCanvasElement, moons: Uint32Array, style: Uint8Array, rogue: Uint8Array): Promise<Space> };

const VERSION = `?v=${process.env.BUILD_STAMP}`;
export const STYLESHEET_URL = `/space.css${VERSION}`;
export const ENGINE_URL = `/space/space.js${VERSION}`;
export const WASM_URL = `/space/space_bg.wasm${VERSION}`;
export const FONT_URLS = ["/fonts/ibm-plex-mono-400.woff2", "/fonts/ibm-plex-mono-500.woff2", "/fonts/ibm-plex-sans-condensed-500.woff2"];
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
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: STYLESHEET_URL, onload, onerror });
    document.head.append(link);
  });
}

async function loadEngine() {
  const module = await counted(import(/* webpackIgnore: true */ /* turbopackIgnore: true */ ENGINE_URL));
  await module.default({ module_or_path: WASM_URL });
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
