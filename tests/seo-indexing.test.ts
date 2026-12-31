import { expect, it } from "vitest";
import { siteCanIndex } from "@/lib/seo-indexing";

it("requires a configured HTTPS deployment and denies protected preview and local demo indexing", () => {
  const published = { origin: "https://example.com", databaseReady: true, deployment: "production" };
  expect(siteCanIndex(published)).toBe(true);
  expect(siteCanIndex({ ...published, deployment: "preview" })).toBe(false);
  expect(siteCanIndex({ ...published, databaseReady: false })).toBe(false);
  expect(siteCanIndex({ ...published, noindex: true })).toBe(false);
  expect(siteCanIndex({ ...published, origin: "https://localhost:43243" })).toBe(false);
  expect(siteCanIndex({ ...published, origin: "http://127.0.0.1:43243" })).toBe(false);
  expect(siteCanIndex({ ...published, origin: "invalid" })).toBe(false);
});
