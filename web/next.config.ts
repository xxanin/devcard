import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  env: { BUILD_REV: new Date().toISOString().slice(0, 10).replaceAll("-", "."), BUILD_STAMP: Date.now().toString(36) },
};

export default config;
