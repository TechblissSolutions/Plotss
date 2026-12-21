import { buildPublishableKey } from "@clerk/shared/keys";
import { describe, expect, it } from "vitest";
import { allowsClerkCheck, getClerkCheckConfig, isSyntheticClerkEmail } from "../scripts/clerk-check/config.mjs";

const issuerHost = "synthetic.clerk.accounts.dev";
const env = {
  NODE_ENV: "development",
  PLOTSS_CLERK_DEV_CHECK: "1",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from(`${issuerHost}$`).toString("base64url")}`,
  CLERK_SECRET_KEY: "sk_test_synthetic",
  PLOTSS_CLERK_ISSUER: `https://${issuerHost}`,
} as const;

describe("Clerk development check guards", () => {
  it("requires the development runtime, process opt-in and exact loopback host", () => {
    expect(allowsClerkCheck("localhost:43221", env)).toBe(true);
    expect(allowsClerkCheck("localhost:43221", { ...env, NODE_ENV: "production" })).toBe(false);
    expect(allowsClerkCheck("localhost:43221", { ...env, PLOTSS_CLERK_DEV_CHECK: "" })).toBe(false);
    expect(allowsClerkCheck("localhost:43222", env)).toBe(false);
    expect(allowsClerkCheck("127.0.0.1:43221", env)).toBe(false);
    expect(allowsClerkCheck("example.test:43221", env)).toBe(false);
  });

  it("requires an explicitly approved issuer that matches the development key", () => {
    expect(getClerkCheckConfig(env)?.issuer).toBe(env.PLOTSS_CLERK_ISSUER);
    expect(getClerkCheckConfig({ ...env, PLOTSS_CLERK_ISSUER: "" })).toBeNull();
    expect(getClerkCheckConfig({ ...env, PLOTSS_CLERK_ISSUER: "https://other.clerk.accounts.dev" })).toBeNull();
    expect(getClerkCheckConfig({ ...env, PLOTSS_CLERK_ISSUER: `${env.PLOTSS_CLERK_ISSUER}/extra` })).toBeNull();
  });

  it("rejects missing, invalid or production credentials", () => {
    expect(getClerkCheckConfig({ ...env, CLERK_SECRET_KEY: "" })).toBeNull();
    expect(getClerkCheckConfig({ ...env, CLERK_SECRET_KEY: "sk_live_synthetic" })).toBeNull();
    expect(getClerkCheckConfig({ ...env, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "" })).toBeNull();
    expect(getClerkCheckConfig({ ...env, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: buildPublishableKey("clerk.example.com") })).toBeNull();
  });

  it("only accepts Clerk's synthetic email pattern for automated login", () => {
    expect(isSyntheticClerkEmail("test+clerk_test@example.com")).toBe(true);
    expect(isSyntheticClerkEmail("test@example.com")).toBe(false);
    expect(isSyntheticClerkEmail("test+clerk_test-other@example.com")).toBe(false);
  });
});
