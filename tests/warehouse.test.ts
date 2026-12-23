import { describe, expect, it } from "vitest";
import type { AskingTerms } from "@/lib/marketplace";
import { formatWarehouseMoney, isWarehouseRental, readWarehouseFacts, usableSqft, warehouseCosts, warehouseFit, warehouseQuestions } from "@/lib/warehouse";

const terms: AskingTerms = { type: "rent", amount: 25, basis: "per_sqft", period: "month", chargeable_sqft: 20000, version: 1 };
const facts = {
  usable: { value: "17500", unit: "sqft" }, docks: 0,
  maintenance: { status: "stated", amount: "2", basis: "per_sqft", period: "month" },
} as const;

describe("warehouse decision", () => {
  it("uses billed space for rent and maintenance and usable space for fit", () => {
    const cost = warehouseCosts(terms, facts);
    expect(formatWarehouseMoney(cost.lines[0].amount!)).toBe("₹5,00,000");
    expect(formatWarehouseMoney(cost.lines[1].amount!)).toBe("₹40,000");
    expect(formatWarehouseMoney(cost.known)).toBe("₹5,40,000");
    expect(cost.exclusions).toEqual(["Other recurring charges"]);
    expect(warehouseFit(terms, facts, "18000", "500000")).toEqual({
      area: "500 sq ft short (17,500 sq ft usable)", budget: "₹40,000 over budget in known monthly charges",
    });
    expect(warehouseFit(terms, facts, "", "600000").budget).toMatch(/^Needs confirmation/);
    expect(warehouseQuestions(terms, facts).join(" ")).toContain("Can my vehicle enter and turn?");
  });

  it("normalizes annual totals without using billed area, and keeps upfront costs separate", () => {
    const cost = warehouseCosts({ ...terms, type: "lease", amount: 4800000, basis: "total", period: "year" }, {
      maintenance: { status: "included" }, other: { status: "none" }, deposit: { status: "stated", amount: "800000" },
      brokerage: { status: "stated", amount: "400000" },
    });
    expect(formatWarehouseMoney(cost.known)).toBe("₹4,00,000");
    expect(cost.complete).toBe(true);
  });

  it("rounds display once and keeps incomplete charges out of the subtotal", () => {
    const cost = warehouseCosts({ ...terms, amount: 1, basis: "total", period: "year" }, {
      maintenance: { status: "stated", amount: "0" }, other: { status: "stated", amount: "1", basis: "total", period: "year" },
    });
    expect(formatWarehouseMoney(cost.known)).toBe("₹0.17");
    expect(cost.exclusions).toEqual(["Maintenance"]);
    expect(warehouseCosts({ ...terms, chargeable_sqft: null }).hasKnown).toBe(false);
    expect(warehouseCosts({ ...terms, period: null }).hasKnown).toBe(false);
  });

  it("keeps zero docks distinct from missing dimensions and validates explicit units", () => {
    expect(readWarehouseFacts(facts)).toEqual(facts);
    expect(readWarehouseFacts({ height: { unit: "feet", value: "4" } })).toBeNull();
    expect(readWarehouseFacts({ power: { unit: "watts", value: "30" } })).toBeNull();
    expect(readWarehouseFacts({ usable: { unit: "sqft", value: "17500.001" } })).toBeNull();
    expect(readWarehouseFacts({ reportedBy: "internal" })).toBeNull();
    expect(usableSqft({ unit: "sqm", value: "1" })).toBeCloseTo(10.7639, 4);
    expect(isWarehouseRental("Warehousing", "Lease")).toBe(true);
    expect(isWarehouseRental("Warehousing", "Buy")).toBe(false);
    expect(isWarehouseRental("Industrial", "Rent")).toBe(false);
  });
});
