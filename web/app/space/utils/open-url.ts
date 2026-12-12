const opensInPlace = (url: string) => url.startsWith("mailto:");

export function newTabProps(url: string) {
  return opensInPlace(url) ? {} : { target: "_blank", rel: "noopener" };
}

export function openUrl(url: string) {
  if (!url || url === "#") return;
  window.open(url, opensInPlace(url) ? "_self" : "_blank", "noopener");
}
