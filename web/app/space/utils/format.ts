const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = 3600;

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function utcOffset(date = new Date()) {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes < 0 ? "−" : "+";
  const hours = pad2(Math.floor(Math.abs(minutes) / MINUTES_PER_HOUR));
  const rest = Math.abs(minutes) % MINUTES_PER_HOUR;
  return `UTC${sign}${hours}${rest ? `:${pad2(rest)}` : ""}`;
}

export function clockText(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())} ${utcOffset(date)}`;
}

export function durationText(seconds: number) {
  const hours = Math.floor(seconds / SECONDS_PER_HOUR);
  const minutes = Math.floor(seconds / MINUTES_PER_HOUR) % MINUTES_PER_HOUR;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds % MINUTES_PER_HOUR)}`;
}
