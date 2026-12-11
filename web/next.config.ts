import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

import type { NextConfig } from "next";

const KB = 1024;
const SPACE_SRC = join(process.cwd(), "../space/src");
const WASM = join(process.cwd(), "public/space/space_bg.wasm");

function lineCount(dir: string, extension: string) {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(extension))
    .reduce((sum, file) => sum + readFileSync(join(dir, file), "utf8").trimEnd().split("\n").length, 0);
}

function wasmSizes() {
  try {
    const wasm = readFileSync(WASM);
    return { raw: Math.round(wasm.length / KB), brotli: Math.round(brotliCompressSync(wasm).length / KB) };
  } catch {
    return { raw: 0, brotli: 0 };
  }
}

const wasm = wasmSizes();

const config: NextConfig = {
  output: "export",
  env: {
    BUILD_REV: new Date().toISOString().slice(0, 10).replaceAll("-", "."),
    BUILD_STAMP: Date.now().toString(36),
    WASM_KB: String(wasm.raw),
    WASM_BROTLI_KB: String(wasm.brotli),
    RUST_LINES: String(lineCount(SPACE_SRC, ".rs")),
    WGSL_LINES: String(lineCount(SPACE_SRC, ".wgsl")),
  },
};

export default config;
