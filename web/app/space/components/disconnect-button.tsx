"use client";

import { useRef } from "react";

import { sfx } from "../utils/sfx";

const ALERT_DELAY = 700;

interface Props {
  onClick(): void;
}

export function DisconnectButton({ onClick }: Props) {
  const alertTimer = useRef(0);
  return (
    <button
      onClick={onClick}
      onPointerEnter={() => {
        alertTimer.current = window.setTimeout(() => sfx.alert(), ALERT_DELAY);
      }}
      onPointerLeave={() => clearTimeout(alertTimer.current)}
    >
      Disconnect
    </button>
  );
}
