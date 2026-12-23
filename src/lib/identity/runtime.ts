import "server-only";
import { getClerkCheckConfig } from "../../../scripts/clerk-check/config.mjs";

export function clerkRuntime() {
  const provider = process.env.PLOTSS_AUTH_PROVIDER;
  if (!provider || provider === "supabase") return null;
  if (provider !== "clerk") throw new Error("Unsupported Plotss authentication provider.");

  const config = getClerkCheckConfig();
  const origin = process.env.PLOTSS_LOCAL_CLERK_ORIGIN;
  const phase = process.env.PLOTSS_LOCAL_DB_PHASE;
  const [api, app] = phase === "phase3" ? [56131, 43236] : phase === "phase2" ? [56131, 43235] : phase === "phase1c" ? [56031, 43234] : phase === "phase1b" ? [55931, 43233] : phase === "phase1a" ? [55831, 43231]
    : phase === "phase0e" ? [55631, 43226] : phase === "phase0d" ? [55531, 43223] : [55431, 43220];
  if (!config || process.env.NODE_ENV !== "development" || !["phase0b2", "phase0c", "phase0d", "phase0e", "phase1a", "phase1b", "phase1c", "phase2", "phase3"].includes(phase ?? "") ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== `http://127.0.0.1:${api}` || origin !== `http://localhost:${app}`) {
    throw new Error("Clerk mode requires the guarded local launcher.");
  }
  return { ...config, origin };
}
