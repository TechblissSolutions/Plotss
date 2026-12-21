import { parsePublishableKey } from "@clerk/shared/keys";

// Keep the listener and Clerk's Next.js loopback rewrite on the same hostname.
export const clerkCheckHost = "localhost";
export const clerkCheckPort = "43221";
export const clerkCheckOrigin = `http://${clerkCheckHost}:${clerkCheckPort}`;
export const clerkCheckPath = "/dev/clerk-check";

export const clerkCredentialNames = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "PLOTSS_CLERK_ISSUER",
];

/** @param {string | null} host */
export function allowsClerkCheck(host, env = process.env) {
  return env.NODE_ENV === "development" && env.PLOTSS_CLERK_DEV_CHECK === "1" &&
    host === `${clerkCheckHost}:${clerkCheckPort}`;
}

export function getClerkCheckConfig(env = process.env) {
  const publishableKey = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = env.CLERK_SECRET_KEY;
  const approvedIssuer = env.PLOTSS_CLERK_ISSUER?.replace(/\/$/, "");
  if (!publishableKey || !secretKey || !approvedIssuer) return null;

  // Inspect provider configuration only. Clerk verifies the request session.
  const parsed = parsePublishableKey(publishableKey);
  if (parsed?.instanceType !== "development" || !/^sk_test_[A-Za-z0-9_-]+$/.test(secretKey) || secretKey.trim() !== secretKey ||
      !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.accounts\.dev$/.test(parsed.frontendApi)) {
    return null;
  }

  const issuer = `https://${parsed.frontendApi}`;
  return issuer === approvedIssuer ? { issuer, publishableKey, secretKey } : null;
}

/** @param {unknown} email */
export function isSyntheticClerkEmail(email) {
  return typeof email === "string" && /^[^@\s]+\+clerk_test@[^@\s]+\.[^@\s]+$/i.test(email);
}
