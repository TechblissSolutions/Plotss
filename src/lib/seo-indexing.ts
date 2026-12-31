export function siteCanIndex(config: { origin: string; databaseReady: boolean; deployment?: string; noindex?: boolean }): boolean {
  if (!config.databaseReady || config.noindex || config.deployment === "preview") return false;
  try {
    const url = new URL(config.origin);
    return url.protocol === "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}
