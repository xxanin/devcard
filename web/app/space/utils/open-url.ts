export function openUrl(url: string) {
  if (!url || url === "#") return;
  window.open(url, url.startsWith("mailto:") ? "_self" : "_blank", "noopener");
}
