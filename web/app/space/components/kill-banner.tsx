"use client";

import { createPortal } from "react-dom";

export function KillBanner() {
  return createPortal(
    <div className="kill" aria-hidden>
      <div className="kill-banner">
        <b>!</b>
        <span>WARNING · DISCONNECT WILL TERMINATE THE LINK</span>
        <b>!</b>
      </div>
    </div>,
    document.body,
  );
}
