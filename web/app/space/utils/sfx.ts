import { read, write } from "./storage";

const STORAGE_KEY = "devcard-sfx";
const FILE_VOLUME = 0.3;

let ctx: AudioContext | null = null;
let out: GainNode;
let noiseBuf: AudioBuffer;
let enabled = false;

export function sfxEnabled() {
  return enabled;
}

export function loadSfx() {
  enabled = read(STORAGE_KEY) !== "0";
  return enabled;
}

export function setSfx(on: boolean) {
  enabled = on;
  write(STORAGE_KEY, on ? "1" : "0");
  if (on) resumeSfx();
  else ctx?.suspend();
}

export function resumeSfx() {
  if (!enabled) return;
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.22;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 7000;
    out.connect(tone).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  ctx.resume();
}

const fileBuffers = new Map<string, Promise<AudioBuffer>>();

function loadFile(c: AudioContext, url: string) {
  let buffer = fileBuffers.get(url);
  if (!buffer) {
    buffer = fetch(url)
      .then((response) => response.arrayBuffer())
      .then((data) => c.decodeAudioData(data));
    fileBuffers.set(url, buffer);
  }
  return buffer;
}

export function playFile(url: string, fallback: () => void) {
  const c = live();
  if (!c) return null;
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  const start = (buffer: AudioBuffer) => {
    if (stopped) return;
    const gain = c.createGain();
    gain.gain.value = FILE_VOLUME;
    source = c.createBufferSource();
    source.buffer = buffer;
    source.connect(gain).connect(c.destination);
    source.start();
  };
  const failed = () => {
    if (!stopped) fallback();
  };
  loadFile(c, url).then(start, failed);
  return {
    stop() {
      stopped = true;
      source?.stop();
    },
  };
}

function live() {
  return enabled && ctx && ctx.state === "running" ? ctx : null;
}

function env(c: AudioContext, peak: number, dur: number, at: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  return g;
}

function blip(freq: number, dur: number, peak: number, delay = 0, to?: number, type: OscillatorType = "square") {
  const c = live();
  if (!c) return;
  const at = c.currentTime + delay;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(env(c, peak, dur, at));
  o.start(at);
  o.stop(at + dur + 0.02);
}

function hiss(dur: number, freq: number, q: number, peak: number, delay = 0) {
  const c = live();
  if (!c) return;
  const at = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = freq;
  bp.Q.value = q;
  src.connect(bp).connect(env(c, peak, dur, at));
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

const jitter = (x: number) => x * (0.92 + Math.random() * 0.16);

export const sfx = {
  tune() {
    hiss(0.01, jitter(4200), 5, 0.5);
    hiss(0.16, jitter(1700), 0.9, 0.16, 0.012);
  },
  lock() {
    blip(1046, 0.05, 0.07);
    blip(1568, 0.08, 0.07, 0.065);
  },
  card() {
    for (let i = 0; i < 4; i++) blip(jitter(1500 + (i % 2) * 700), 0.016, 0.035, 0.03 + i * 0.045);
  },
  boot() {
    blip(180, 0.4, 0.06, 0, 1400, "sine");
    hiss(0.012, 4200, 5, 0.4, 0.42);
    blip(1046, 0.05, 0.05, 0.46);
  },
  ring() {
    for (let burst = 0; burst < 3; burst++)
      for (let i = 0; i < 8; i++) blip(i % 2 ? 1620 : 2160, 0.026, 0.045, burst * 0.28 + i * 0.03);
  },
  connect() {
    hiss(0.28, 2400, 0.4, 0.2);
    blip(880, 0.06, 0.05, 0.26, 1760);
    blip(1760, 0.05, 0.05, 0.33);
  },
  hangup() {
    hiss(0.2, 1800, 0.5, 0.16);
    blip(1500, 0.18, 0.05, 0.02, 300);
  },
  ping() {
    for (let i = 0; i < 3; i++) blip(1480, 0.5, 0.06 / (i + 1), i * 0.28, 1400, "sine");
  },
  alert() {
    blip(520, 0.09, 0.05);
    blip(390, 0.14, 0.05, 0.1);
  },
  glitch() {
    hiss(0.18, jitter(900), 0.6, 0.22);
    blip(jitter(70), 0.16, 0.05, 0, 40, "sawtooth");
  },
  type() {
    blip(jitter(2300), 0.012, 0.018);
  },
  off() {
    blip(880, 0.22, 0.06, 0, 160, "sine");
  },
};
