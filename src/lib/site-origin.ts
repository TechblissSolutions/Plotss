export const PLOTSS_PRODUCTION_ORIGIN = "https://plotss.com";

export function authCallbackUrl(origin: string, next: "/onboarding" | "/reset-password") {
  const canonical = new URL(PLOTSS_PRODUCTION_ORIGIN);
  const input = new URL(origin);
  const isProductionAlias = input.protocol === "https:" && !input.port && input.hostname === `www.${canonical.hostname}`;
  const callback = new URL("/auth/callback", isProductionAlias ? canonical : input.origin);
  callback.search = `next=${next}`;
  return callback.toString();
}
