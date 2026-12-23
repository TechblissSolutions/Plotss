import { describe, expect, it } from "vitest";
import { emptyMatch, emptyMatchQuery, matchQuestions, type MatchOffer, type MatchReason } from "../src/lib/matching";
import { warehouseCosts } from "../src/lib/warehouse";
import { landCosts } from "../src/lib/industrial-land";

describe("Phase 2 matching contract and enquiry draft", () => {
  it("suggests relevant questions without copying the private thresholds, quote or an already-known issue", () => {
    const rule = { key: "usable", priority: "required", status: "unknown", code: "missing", source: "lister",
      requested: "18000", requestedUnit: "sqft", observed: null, observedUnit: "sqft", difference: null, missing: [] } as const;
    const offer: MatchOffer = { id: "id", slug: "test", title: "Fixture", city: "Ghaziabad", group: "confirm", review: null,
      availability: { state: "due", reportedAt: null, source: null, until: null, priceConfirmed: false }, termsVersion: 8,
      preferences: { met: 0, missed: 0, unknown: 0 }, reasons: [
        { ...rule, missing: [] }, { ...rule, key: "recent", missing: [] },
        { ...rule, key: "costBudget", status: "missed", requested: "550000", missing: [] } satisfies MatchReason,
      ],
    };
    expect(matchQuestions(offer)).toBe("What is the usable covered area? Is the property still available?");
    expect(emptyMatchQuery(emptyMatch)).toBe(true);
    expect(emptyMatchQuery({ ...emptyMatch, criteria: { docks: { value: "0", unit: "count", priority: "preferred" } } })).toBe(false);
  });

  it("matches the SQL warehouse and annual land fixture pricing using the existing display arithmetic", () => {
    const warehouse = warehouseCosts({ type: "rent", amount: 25, basis: "per_sqft", period: "month", chargeable_sqft: 20000, version: 1 }, {
      maintenance: { status: "stated", amount: "2", basis: "per_sqft", period: "month" }, other: { status: "none" },
    });
    expect(warehouse.complete).toBe(true);
    expect(Number(warehouse.known) / 120_000).toBe(540_000);
    const parcel = landCosts({ offered: { value: "2400", unit: "sqm" }, price: { basis: "total", amount: "1200000", period: "year" },
      recurring: { status: "stated", amount: "10000", period: "month", payer: "buyer" },
      deposit: { status: "stated", amount: "300000", payer: "buyer" },
    }, "lease");
    expect(Number(parcel.knownMonthly) / 1_200_000_000).toBe(110_000);
    expect(Number(parcel.lines.find((line) => line.name === "Refundable deposit")?.amount) / 1_200_000_000).toBe(300_000);
  });
});
