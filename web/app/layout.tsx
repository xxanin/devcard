import type { Metadata, Viewport } from "next";

import { ENGINE_URL, FONT_URLS, STYLESHEET_URL, WASM_URL } from "./space/utils/engine-loader";

const TITLE = "Artem Kravchenko";
const DESCRIPTION = "Artem Kravchenko, Head of Product at FlashProxy and full-stack TypeScript engineer in Poznań. Links, projects and CV.";
const SITE = "https://devcard.pages.dev";
const SHARE_IMAGE = { url: "/og.jpg", width: 1200, height: 630, alt: "Artem Kravchenko's devcard: a HUD panel over a planet in space" };
const CONNECT_TIMEOUT = 8000;
const INK = "#020504";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website", url: "/", images: [SHARE_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [SHARE_IMAGE.url] },
};

export const viewport: Viewport = { themeColor: INK };

const PRELOADS = [
  { rel: "preload", as: "style", href: STYLESHEET_URL },
  { rel: "modulepreload", href: ENGINE_URL },
  { rel: "preload", as: "fetch", href: WASM_URL, crossOrigin: "" },
  ...FONT_URLS.map((href) => ({ rel: "preload", as: "font", href, crossOrigin: "" })),
];

const RETURNING = `try{var h=document.documentElement;if(localStorage.getItem("devcard-space")==="1"||location.hash.length>1){h.classList.add("returning");${JSON.stringify(PRELOADS)}.forEach(function(p){document.head.appendChild(Object.assign(document.createElement("link"),p))});setTimeout(function(){h.classList.remove("returning")},${CONNECT_TIMEOUT})}}catch(e){}`;
const HIDE = `html.returning{background:${INK}}html.returning body>*{visibility:hidden}html.returning::after{content:"CONNECTING";position:fixed;inset:0;display:grid;place-items:center;font:11px/1 ui-monospace,Menlo,monospace;letter-spacing:.08em;color:rgba(159,232,200,.6)}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RETURNING }} />
        <style dangerouslySetInnerHTML={{ __html: HIDE }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
