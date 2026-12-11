import type { CSSProperties, Ref } from "react";

import { pad2 } from "../utils/format";
import type { Label } from "../utils/targets";
import { LabelCard } from "./label-card";

interface Props {
  label: Label;
  ref: Ref<HTMLButtonElement>;
}

function tagText(label: Label) {
  return label.moon < 0 ? `${pad2(label.link + 1)} ${label.text}` : label.text;
}

export function SceneLabel({ label, ref }: Props) {
  const isMoon = label.moon >= 0;
  return (
    <button
      type="button"
      ref={ref}
      className={isMoon ? "label moon" : "label"}
      tabIndex={-1}
      data-link={label.link}
      data-moon={isMoon ? label.moon : undefined}
      style={label.color ? ({ "--c": label.color } as CSSProperties) : undefined}
    >
      <span data-tag={label.tag || undefined}>{tagText(label)}</span>
      {label.card && <i className="card-link" />}
      <LabelCard label={label} />
    </button>
  );
}
