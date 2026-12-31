import { describe, expect, it } from "vitest";
import { authCallbackUrl, PLOTSS_PRODUCTION_ORIGIN, sharedListingUrl } from "@/lib/site-origin";

describe("Plotss authentication callback origin", () => {
  it("uses the confirmed production origin and canonicalizes the www alias", () => {
    expect(PLOTSS_PRODUCTION_ORIGIN).toBe("https://plotss.com");
    expect(authCallbackUrl("https://www.plotss.com", "/onboarding")).toBe("https://plotss.com/auth/callback?next=/onboarding");
    expect(authCallbackUrl("https://plotss.com", "/reset-password")).toBe("https://plotss.com/auth/callback?next=/reset-password");
  });

  it("keeps confirmation and recovery in the isolated test origin", () => {
    expect(authCallbackUrl("http://127.0.0.1:43246", "/reset-password")).toBe("http://127.0.0.1:43246/auth/callback?next=/reset-password");
  });

  it("shares the exact public listing route without draft parameters", () => {
    expect(sharedListingUrl("https://www.plotss.com/listing/old?ask=details", "warehouse-noida")).toBe("https://plotss.com/listing/warehouse-noida");
    expect(sharedListingUrl("http://127.0.0.1:43246", "warehouse-noida")).toBe("http://127.0.0.1:43246/listing/warehouse-noida");
  });
});
