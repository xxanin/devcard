import type { CSSProperties } from "react";

import type { Link } from "@/app/data/profile";

import { pad2 } from "../utils/format";

interface Props {
  link: Link;
  index: number;
}

export function SectorCard({ link, index }: Props) {
  if (!link.card) return null;
  return (
    <div className="sector" data-for={index}>
      <div className="sector-head">
        <span>SECTOR {pad2(index + 1)}</span>
        <b>{link.label}</b>
        <em>{link.tag}</em>
      </div>
      <span className="sector-sub">{link.card.sub}</span>
      {link.card.rows?.map(([key, value]) => (
        <span key={key} className="sector-row">
          <i>{key}</i>
          {value}
        </span>
      ))}
      {link.satellites && (
        <div className="sector-sats">
          <i>SATELLITES · {link.satellites.length}</i>
          {link.satellites.map((moon) => (
            <span key={moon.label} style={{ "--c": moon.color } as CSSProperties}>
              <span>{moon.label}</span>
              <em>{moon.tag}</em>
            </span>
          ))}
        </div>
      )}
      {link.card.points?.map((point) => (
        <span key={point} className="sector-pt">
          {point}
        </span>
      ))}
    </div>
  );
}
