const GALAXY_SIZE = 4.4;
const MOON_RADIUS = 0.9;
const BODY_RADIUS = 1.6;

interface Props {
  kind: string;
}

export function BlipShape({ kind }: Props) {
  if (kind === "galaxy") return <rect x={-GALAXY_SIZE / 2} y={-GALAXY_SIZE / 2} width={GALAXY_SIZE} height={GALAXY_SIZE} />;
  return <circle r={kind === "moon" ? MOON_RADIUS : BODY_RADIUS} />;
}
