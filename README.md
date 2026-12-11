# devcard

My developer card: https://devcard.pages.dev

It opens as a plain HTML page with no styles: name, stack, links, work history. The
"Click me!" button turns it into a codec-style HUD over a WebGPU space scene. Each link is a
planet in its own galaxy, each project or job is a moon, and you fly the camera between them.
There's a terminal (press `/`, or the button in the corner) and a couple of things to find.

- `web/` is Next.js with a static export. All the personal content is in
  `web/app/data/profile.ts`; the secret codec call is in `web/app/data/call.config.ts`.
- `space/` is Rust compiled to wasm. It talks to WebGPU directly through `web-sys`, with no
  engine. The shaders are in `space/src/shaders/`.

Browsers without WebGPU still get the plain page and the HUD, just without the scene.

## Running it

Needs Node, pnpm, Rust with the `wasm32-unknown-unknown` target, and `wasm-pack`.

```sh
cd web
pnpm install
pnpm build      # builds the wasm, then the static site into web/out
pnpm preview    # serves web/out on :3000
```

For `pnpm dev`, run `pnpm wasm` once first.

## Deploying

The site is hosted on Cloudflare Pages. `pnpm run deploy` builds it and uploads `web/out`
to the `devcard` project. Run `npx wrangler login` once first.

## Codec call

Everything about the call lives in `web/app/data/call.config.ts`: caller name, portraits,
frequency, the lines and their moods. The ring is `web/public/call/ring.mp3`; set `ring` to
`null` to use the built-in synth ring instead.

Notes for AI agents and contributors are in `AGENTS.md`.
