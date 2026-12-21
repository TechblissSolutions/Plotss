function legacyClaims(key: string): { role?: string; ref?: string } | null {
  try {
    const parts = key.split(".");
    if (parts.length !== 3) return null;
    const { role, ref } = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return { role, ref };
  } catch {
    return null;
  }
}

function projectRef(url: URL) {
  return /^([a-z0-9-]+)\.supabase\.co$/.exec(url.hostname)?.[1];
}

function requireSameProject(url: URL, ref?: string) {
  const expected = projectRef(url);
  if (expected && ref && expected !== ref) {
    throw new Error("Supabase configuration refers to different projects.");
  }
}

export function resolvePublicSupabase(urlValue?: string, publishable?: string, anon?: string) {
  const url = urlValue?.trim();
  const primary = publishable?.trim();
  const legacy = anon?.trim();
  const key = primary || legacy;
  if (!url && !key) return null;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and a Supabase public key together.");

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid Supabase API origin.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/" ||
    (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:"))) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid Supabase API origin.");
  }

  for (const candidate of [primary, legacy]) {
    if (!candidate) continue;
    const claims = legacyClaims(candidate);
    if (!candidate.startsWith("sb_publishable_") && claims?.role !== "anon") {
      throw new Error("Supabase public variables must contain a publishable or legacy anon key.");
    }
    requireSameProject(parsed, claims?.ref);
  }
  return { url: parsed.origin, key };
}

export function resolveServerSupabase(
  publicConfig: ReturnType<typeof resolvePublicSupabase>,
  secret?: string,
) {
  const key = secret?.trim();
  if (!publicConfig && !key) return null;
  if (!publicConfig || !key) {
    throw new Error("Set the Supabase public configuration and SUPABASE_SERVICE_ROLE_KEY together.");
  }
  const claims = legacyClaims(key);
  if (!key.startsWith("sb_secret_") && claims?.role !== "service_role") {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must contain a server secret or legacy service role key.");
  }
  requireSameProject(new URL(publicConfig.url), claims?.ref);
  return { url: publicConfig.url, key };
}
