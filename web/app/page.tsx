import type { CSSProperties } from "react";

import { profile } from "@/app/data/profile";
import { SpaceMode } from "@/app/space/space-mode";
import { newTabProps } from "@/app/space/utils/open-url";
import { frequency } from "@/app/space/utils/targets";

export default function Page() {
  return (
    <main data-file={profile.file.title} data-file-id={profile.file.id}>
      <h1 data-kana={profile.kana}>{profile.name}</h1>
      <p>{profile.role}</p>
      <SpaceMode />
      <p className="plain">{profile.brief}.</p>
      <dl className="stats">
        {profile.stats.map((stat) => (
          <div key={stat.key}>
            <dt data-key={stat.key}>{stat.label}</dt>
            <dd>
              {stat.value}
              {stat.note && <small> {stat.note}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <ul data-count={profile.links.filter((link) => !link.secret).length}>
        {profile.links.map((link, i) => (
          <li key={link.label} data-link={i} hidden={link.secret} style={{ "--n": i } as CSSProperties}>
            <a href={link.url} {...newTabProps(link.url)} data-tag={link.tag} data-freq={frequency(i, -1).toFixed(2)}>
              {link.label}
            </a>
            {link.note && <span className="plain"> - {link.note}</span>}
            {link.satellites && (
              <ul>
                {link.satellites.map((sat, j) => (
                  <li
                    key={sat.label}
                    data-link={i}
                    data-moon={j}
                    data-active-post={sat.active || undefined}
                    data-hud-only={sat.copy ? true : undefined}
                    hidden={!!sat.copy}
                    style={{ "--i": j } as CSSProperties}
                  >
                    <a href={sat.url} {...newTabProps(sat.url)} data-tag={sat.tag} data-freq={frequency(i, j).toFixed(2)} style={{ "--c": sat.color } as CSSProperties}>
                      {sat.label}
                    </a>
                    {sat.note && <span className="plain"> - {sat.note}</span>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
