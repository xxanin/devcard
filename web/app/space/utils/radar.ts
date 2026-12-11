export const RADAR_RADIUS = 46;
const CENTER = 50;

export function conePath(half: number) {
  const x = Math.sin(half) * RADAR_RADIUS;
  const y = Math.cos(half) * RADAR_RADIUS;
  return `M${CENTER} ${CENTER}L${CENTER - x} ${CENTER - y}A${RADAR_RADIUS} ${RADAR_RADIUS} 0 0 1 ${CENTER + x} ${CENTER - y}Z`;
}

export function blipTransform(x: number, y: number) {
  return `translate(${CENTER + x * RADAR_RADIUS} ${CENTER - y * RADAR_RADIUS})`;
}
