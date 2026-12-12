export type Card = { sub: string; rows?: [string, string][]; points?: string[] };

export type Moon = {
  card?: Card;
  label: string;
  url: string;
  tag: string;
  brief: string;
  color: string;
  size?: number;
  active?: boolean;
  copy?: string;
  note?: string;
};

export type Stat = { key: string; label: string; value: string; note?: string };

export type Link = { label: string; url: string; tag: string; note?: string; brief?: string; card?: Card; satellites?: Moon[]; secret?: boolean; list?: "projects" | "jobs" };

const LANG = { Swift: "#f05138", Svelte: "#ff3e00", Rust: "#dea584", TypeScript: "#3178c6" };
const GH = "https://github.com/xxanin";
const LI = "https://www.linkedin.com/in/akravc";
const EMAIL = "akravchenko6216@gmail.com";
const MAILTO = `mailto:${EMAIL}`;
const WASM_KB = process.env.WASM_KB;
const WASM_BROTLI_KB = process.env.WASM_BROTLI_KB;
const RUST_LINES = Number(process.env.RUST_LINES).toLocaleString("en-US");
const WGSL_LINES = Number(process.env.WGSL_LINES).toLocaleString("en-US");

function warsawOffset() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Warsaw", timeZoneName: "shortOffset" }).formatToParts(new Date());
  return (parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT+1").replace("GMT", "UTC");
}

export const profile = {
  name: "Artem Kravchenko",
  kana: "アルチョム・クラフチェンコ",
  file: { title: "PERSONNEL FILE", id: "ID 0451 / 人事記録" },
  role: "Head of Product · Engineer",
  brief: "Head of Product at FlashProxy, after 3+ years as a full-stack TypeScript engineer",
  stats: [
    { key: "LOC", label: "Location", value: "Poznań, PL", note: "52.41N 16.93E" },
    { key: "BACK", label: "Backend", value: "Node · NestJS · Postgres · Redis" },
    { key: "FRONT", label: "Frontend", value: "TypeScript · React · Next.js" },
    { key: "AI", label: "AI", value: "LLM agents · tool calling · evals" },
    { key: "LANG", label: "Languages", value: "UK · EN · PL · DE" },
    { key: "POST", label: "Currently", value: "FlashProxy", note: "head of product" },
  ] satisfies Stat[] as Stat[],
  links: [
    {
      label: "GitHub",
      note: "github.com/xxanin, mostly macOS tools and simulations",
      url: GH,
      tag: "REPO",
      list: "projects",
      card: { sub: "@xxanin · since 2019", rows: [["FOCUS", "macOS tools · simulations · web"], ["LANGS", "Swift · TypeScript · Rust · C · Go"]], points: ["Native Swift apps shipped through a Homebrew tap", "Physics sims in Rust, C++ and CUDA"] },
      satellites: [
        { label: "mdmenu", note: "dmenu for macOS, in Swift (6 stars)", card: { sub: "dmenu for macOS", rows: [["LANG", "Swift"], ["STARS", "6"]], points: ["Faithful dmenu reimplementation: flags, keybinds, behaviour", "Runs existing Linux dmenu scripts unmodified"] }, url: `${GH}/mdmenu`, tag: "SWIFT ★6", color: LANG.Swift, size: 1.35, brief: "A native, dynamic menu for macOS" },
        { label: "blink", note: "a Spotlight replacement for macOS, in Swift", card: { sub: "Spotlight replacement", rows: [["LANG", "Swift"], ["SHIP", "Homebrew cask"]], points: ["Spotlight-identical UI and animations", "Only daily-use features, each tuned to respond fast"] }, url: `${GH}/blink`, tag: "SWIFT", color: LANG.Swift, brief: "Minimal native macOS launcher that replaces Spotlight" },
        { label: "mixer", note: "per-app volume for macOS, in Swift", card: { sub: "Menu bar audio app", rows: [["LANG", "Swift"], ["SHIP", "Homebrew cask"]], points: ["Per-app volume on macOS", "Software volume and native HUD for outputs macOS can't control", "Optional classic volume and brightness HUD"] }, url: `${GH}/mixer`, tag: "SWIFT", color: LANG.Swift, brief: "Per-app volume for macOS, and the classic volume HUD back" },
        { label: "wardex", note: "home security IoT device with a PWA, university team project", card: { sub: "University IoT & cloud project, team of 3", rows: [["STACK", "ESP32 · MQTT · Azure IoT Hub"], ["APP", "Svelte PWA · Node · Postgres"]], points: ["Door event → Azure Function → backend → app over WebSockets", "Arm/disarm, battery, history, NFC/QR pairing"] }, url: `${GH}/wardex`, tag: "SVELTE", color: LANG.Svelte, brief: "Home-protection IoT device with a PWA dashboard, built on Node and Azure" },
        { label: "gravitation-particles", note: "n-body gravity simulation in Rust (4 stars)", card: { sub: "n-body gravity simulation", rows: [["LANG", "Rust"], ["ALGO", "Barnes-Hut, O(n log n)"]], points: ["Groups distant particles to cut force calculations", "Records runs straight to video with ffmpeg"] }, url: `${GH}/gravitation-particles`, tag: "RUST ★4", color: LANG.Rust, size: 1.25, brief: "Gravity simulation with a Barnes-Hut tree" },
      ],
    },
    {
      label: "LinkedIn",
      note: "work history",
      url: LI,
      tag: "NET",
      list: "jobs",
      card: { sub: "in/akravc · Poznań, PL", rows: [["ROLE", "Head of Product"], ["EXP", "3+ years · 5 posts, all remote"]], points: ["SaaS, AI, logistics, marketplace and travel products"] },
      brief: "Service record: five remote posts since 2023",
      satellites: [
        { label: "FlashProxy", note: "head of product since Nov 2026, software engineer before", card: { sub: "Head of Product · Remote · Sep 2026 to now", rows: [["PATH", "Engineer → Head of Product"], ["STACK", "Next.js · Node · Postgres · LLM"]], points: ["LLM staff agents: tool calling, human approval, CI evals", "Idempotent billing APIs, e2e on isolated databases", "New product launch, resumable workflow with audit trail"] }, url: LI, tag: "2026–", color: "#3fd6a0", size: 1.3, active: true, brief: "Built LLM staff agents and safer billing, then promoted to Head of Product" },
        { label: "Signus.ai", note: "software engineer, May 2025 to Aug 2026", card: { sub: "Software engineer · Remote · May 2025 to Aug 2026", rows: [["STACK", "Next.js · NestJS · Socket.io · Stripe"]], points: ["Main contributor to a 6-app Next.js monorepo", "AI assistant chat with token streaming", "Mobile Lighthouse 40 → 95+"] }, url: LI, tag: "2025–26", color: "#9aa7b8", size: 1.2, brief: "AI e-signature SaaS: streaming assistant chat, mobile Lighthouse up from 40 to 95" },
        { label: "Vektor", note: "frontend engineer, Oct 2024 to Apr 2025", card: { sub: "Frontend engineer · Contract · Oct 2024 to Apr 2025", rows: [["STACK", "React · Mapbox GL · Recharts · Tailwind"]], points: ["IFTA fuel-tax reporting with a Mapbox choropleth", "12 analytics charts migrated to Recharts", "500+ icon SVG system, MUI → Tailwind/shadcn"] }, url: LI, tag: "2024–25", color: "#8f9a8a", brief: "Freight TMS: IFTA tax reports, a Mapbox choropleth map and a chart library migration" },
        { label: "TCG World", note: "full-stack engineer, Apr 2024 to Apr 2025", card: { sub: "Full-stack engineer · Contract · Apr 2024 to Apr 2025", rows: [["STACK", "NestJS · Postgres · Drizzle · Next.js"]], points: ["Backend migration from Django to NestJS", "SPA → Next.js SSR: TTFB −68%, LCP 4.2 → 1.6 s", "Wallet and NFT marketplace flows, 2FA"] }, url: LI, tag: "2024–25", color: "#a89a86", brief: "Moved the backend from Django to NestJS and the SPA to Next.js, cutting LCP from 4.2 s to 1.6 s" },
        { label: "winwin.travel", note: "full-stack engineer, Apr 2023 to Sep 2024", card: { sub: "Full-stack engineer · Part-time · Apr 2023 to Sep 2024", rows: [["STACK", "React · Next.js · Node · Nx"]], points: ["Travel platforms with booking and itinerary APIs", "Shared UI in an Nx monorepo (Feature-Sliced Design)"] }, url: LI, tag: "2023–24", color: "#9a8f9e", size: 0.9, brief: "Travel booking platforms on React, Next.js and Node" },
      ],
    },
    {
      label: "Email",
      note: EMAIL,
      url: MAILTO,
      tag: "COMM",
      brief: `Direct line: ${EMAIL}`,
      card: {
        sub: EMAIL,
        rows: [["TZ", `Warsaw · ${warsawOffset()}`], ["WORK", "Remote"], ["LANG", "EN · PL · UK · DE"]],
        points: ["Click to open a draft", "Or grab the address from the relay moon"],
      },
      satellites: [
        {
          label: "copy address",
          url: MAILTO,
          tag: "RELAY",
          color: "#3fd6a0",
          size: 0.8,
          copy: EMAIL,
          brief: "Relay: click to copy the address to your clipboard",
          card: { sub: "Clipboard relay", points: [`Click to copy ${EMAIL}`] },
        },
      ],
    },
    {
      label: "CV",
      note: "PDF, December 2026",
      url: "/cv.pdf",
      tag: "FILE",
      brief: "Full résumé as a PDF, updated December 2026",
      card: {
        sub: "Résumé · PDF · Dec 2026",
        rows: [["EXP", "3+ years · 5 posts"], ["EDU", "Eng. IT · 2027"]],
        points: ["Experience, skills, projects and education", "Click to open"],
      },
      satellites: [
        {
          label: "Collegium Da Vinci",
          note: "engineer's degree in IT, due 2027",
          url: "/cv.pdf",
          tag: "EDU 2027",
          color: "#8fa3b8",
          brief: "Engineer's degree in IT, due in 2027",
          card: { sub: "Engineer's degree · IT · Poznań", rows: [["STATUS", "In progress"], ["ENDS", "2027"]] },
        },
        {
          label: "Languages",
          note: "Ukrainian (native), English (C1), Polish (B2), German (B1)",
          url: "/cv.pdf",
          tag: "4 LANG",
          color: "#b8a88f",
          brief: "Ukrainian native, English C1, Polish B2, German B1",
          card: { sub: "Spoken and written", rows: [["UK", "Native"], ["EN", "C1"], ["PL", "B2"], ["DE", "B1"]] },
        },
      ],
    },
    {
      label: "devcard",
      url: `${GH}/devcard`,
      tag: "SELF",
      secret: true,
      brief: "Unknown signal resolved. It's this page, looking at itself.",
      card: {
        sub: "You are here",
        rows: [["CORE", `Rust → WASM · ${WASM_BROTLI_KB} KB brotli`], ["GPU", "Raw WebGPU via web-sys"], ["SHELL", "Next.js static export"]],
        points: [`${RUST_LINES} lines of Rust and ${WGSL_LINES} of WGSL, no game engine`, "One more channel isn't on the list: 140.8?"],
      },
      satellites: [
        {
          label: "space/",
          url: `${GH}/devcard/tree/main/space`,
          tag: "RUST",
          color: "#3fd6a0",
          brief: "The universe: Rust compiled to wasm, shaders in WGSL",
          card: { sub: "Engine", rows: [["LANG", "Rust · WGSL"], ["SIZE", `${WASM_KB} KB wasm · ${WASM_BROTLI_KB} KB brotli`]], points: ["Galaxies, planets, warp and this camera", "Calls WebGPU directly rather than through wgpu"] },
        },
        {
          label: "web/",
          url: `${GH}/devcard/tree/main/web`,
          tag: "NEXT",
          color: "#3fd6a0",
          size: 0.85,
          brief: "The shell: Next.js, React and one hand-written stylesheet",
          card: { sub: "Shell", rows: [["STACK", "Next.js · React · CSS"]], points: ["Static export with no UI libraries", "Every animation is CSS or a few lines of JS"] },
        },
      ],
    },
  ] as Link[],
};
