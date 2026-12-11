import type { CSSProperties } from "react";

import type { Label } from "../utils/targets";

interface Props {
  label: Label;
}

export function LabelCard({ label }: Props) {
  const card = label.card;
  if (!card) return null;
  const rowCount = card.rows?.length ?? 0;
  return (
    <span className="card">
      <span className="card-head">
        <b>{label.text}</b>
        <em>{label.head}</em>
      </span>
      <span className="card-sub">{card.sub}</span>
      {card.rows?.map(([key, value], r) => (
        <span key={key} className="card-row" style={{ "--r": r } as CSSProperties}>
          <i>{key}</i>
          {value}
        </span>
      ))}
      {card.points?.map((point, r) => (
        <span key={point} className="card-pt" style={{ "--r": r + rowCount } as CSSProperties}>
          {point}
        </span>
      ))}
    </span>
  );
}
