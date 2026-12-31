export const PLOTSS_PRODUCTION_ORIGIN = "https://plotss.com";

function publicOrigin(origin: string) {
  const canonical = new URL(PLOTSS_PRODUCTION_ORIGIN);
  const input = new URL(origin);
  const isProductionAlias = input.protocol === "https:" && !input.port && input.hostname === `www.${canonical.hostname}`;
  return isProductionAlias ? canonical.origin : input.origin;
}

export function authCallbackUrl(origin: string, next: "/onboarding" | "/reset-password") {
  const callback = new URL("/auth/callback", publicOrigin(origin));
  callback.search = `next=${next}`;
  return callback.toString();
}

export function sharedListingUrl(origin: string, slug: string) {
  return new URL(`/listing/${encodeURIComponent(slug)}`, publicOrigin(origin)).toString();
}
