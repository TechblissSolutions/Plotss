import { describe, expect, it } from "vitest";
import { resolvePublicSupabase, resolveServerSupabase } from "../src/lib/supabase/config";

const url = "https://fresh-project.supabase.co";
const publicKey = "sb_publishable_fixture";
const serverKey = "sb_secret_fixture";
const legacy = (role: string, ref: string) =>
  `fixture.${Buffer.from(JSON.stringify({ role, ref })).toString("base64url")}.fixture`;

describe("Supabase environment configuration", () => {
  it("uses demo mode when the entire configuration is blank", () => {
    expect(resolveServerSupabase(resolvePublicSupabase(" ", "", ""), "")).toBeNull();
  });

  it("uses the publishable key and accepts a blank override with a legacy anon key", () => {
    const anon = legacy("anon", "fresh-project");
    expect(resolvePublicSupabase(url, publicKey, anon)?.key).toBe(publicKey);
    expect(resolvePublicSupabase(url, " ", anon)?.key).toBe(anon);
  });

  it("fails closed on partial configuration and mixed legacy project references", () => {
    expect(() => resolvePublicSupabase(url)).toThrow(/together/);
    expect(() => resolvePublicSupabase(undefined, publicKey)).toThrow(/together/);
    expect(() => resolvePublicSupabase(url, publicKey, legacy("anon", "old-project"))).toThrow(/different projects/);
    expect(() => resolveServerSupabase(resolvePublicSupabase(url, publicKey))).toThrow(/together/);
    expect(() => resolveServerSupabase(null, serverKey)).toThrow(/together/);
    expect(() => resolveServerSupabase(resolvePublicSupabase(url, publicKey), legacy("service_role", "old-project"))).toThrow(/different projects/);
  });

  it("accepts the modern server key only on the server path", () => {
    expect(resolveServerSupabase(resolvePublicSupabase(url, publicKey), serverKey)?.key).toBe(serverKey);
    expect(() => resolvePublicSupabase(url, serverKey)).toThrow(/public variables/);
    expect(() => resolveServerSupabase(resolvePublicSupabase(url, publicKey), publicKey)).toThrow(/server secret/);
  });

  it("normalizes a local API origin and rejects non-Supabase URL shapes", () => {
    expect(resolvePublicSupabase(" http://127.0.0.1:55431/ ", publicKey)?.url).toBe("http://127.0.0.1:55431");
    expect(() => resolvePublicSupabase("postgres://fixture@localhost/database", publicKey)).toThrow(/API origin/);
    expect(() => resolvePublicSupabase(url + "/rest/v1", publicKey)).toThrow(/API origin/);
  });
});
