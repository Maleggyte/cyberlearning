export function parseScenarioUrl(value: string): URL | null {
  const clean = value.trim();
  if (!/^https?:\/\//i.test(clean)) return null;
  try {
    const url = new URL(clean);
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

export function isVirtualScenarioHost(host: string) {
  return /(?:^|\.)(localhost|test|local|invalid)\.?$/i.test(host);
}

export function indexScenarioPages<T>(pages: Record<string, T> | undefined): Map<string, T> {
  const index = new Map<string, T>();
  for (const [address, page] of Object.entries(pages ?? {})) {
    const key = parseScenarioUrl(address)?.href ?? address;
    if (!index.has(key) || address === key) index.set(key, page);
  }
  return index;
}

export function resolveScenarioPage<T extends { redirect_to?: string; warning?: string }>(pages: ReadonlyMap<string, T>, address: string) {
  let url = parseScenarioUrl(address)?.href;
  const redirects = new Set<string>();
  while (url && !redirects.has(url) && redirects.size < 8) {
    const page = pages.get(url);
    if (!page) return;
    if (!page.redirect_to || page.warning) return { url, page };
    redirects.add(url);
    url = parseScenarioUrl(page.redirect_to)?.href;
  }
}
