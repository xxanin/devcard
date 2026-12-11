"use client";

import type { Ref } from "react";
import { createPortal } from "react-dom";

import { profile } from "@/app/data/profile";

import { SectorCard } from "./sector-card";

interface Props {
  ref: Ref<HTMLDivElement>;
}

export function SectorCards({ ref }: Props) {
  return createPortal(
    <div className="lockon" ref={ref} aria-hidden>
      <i className="lk tl" />
      <i className="lk tr" />
      <i className="lk bl" />
      <i className="lk br" />
      {profile.links.map((link, i) => (
        <SectorCard key={link.label} link={link} index={i} />
      ))}
    </div>,
    document.body,
  );
}
