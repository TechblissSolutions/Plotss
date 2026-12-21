import { describe, expect, it } from "vitest";
import { askingLabel, comparableAskingAmount, formatIndiaTime, indiaVisitInput, visitInstant, type AskingTerms } from "../src/lib/marketplace";

const rent: AskingTerms = { type: "rent", amount: 25, basis: "per_sqft", period: "month", chargeable_sqft: 20_000, version: 1 };

describe("marketplace terms", () => {
  it("shows both the stated rate and derived Indian-formatted base amount", () => {
    expect(askingLabel(rent)).toContain("per sq ft per month");
    expect(askingLabel(rent)).toContain("5,00,000");
    expect(comparableAskingAmount(rent, "month")).toBe(500_000);
  });

  it("does not compare unlike periods or assume missing legacy terms", () => {
    expect(comparableAskingAmount(rent, "year")).toBeNull();
    expect(comparableAskingAmount({ ...rent, basis: "unknown", period: null }, "month")).toBeNull();
    expect(comparableAskingAmount({ ...rent, chargeable_sqft: null }, "month")).toBeNull();
    expect(askingLabel({ ...rent, basis: "unknown", period: null })).toContain("unverified");
  });
});

describe("India time visit inputs", () => {
  it("round trips a requested local time without relying on the machine timezone", () => {
    expect(visitInstant("2027-02-12", "14:00")).toBe("2027-02-12T08:30:00.000Z");
    expect(indiaVisitInput("2027-02-12T08:30:00.000Z")).toEqual({ date: "2027-02-12", time: "14:00" });
  });

  it("rejects impossible dates and clocks", () => {
    expect(visitInstant("2027-02-29", "14:00")).toBeNull();
    expect(visitInstant("2027-02-12", "24:15")).toBeNull();
  });

  it("normalizes visit label spacing across browser and server locale data", () => {
    const label = formatIndiaTime("2027-02-12T08:30:00.000Z", "2027-02-12T10:30:00.000Z");
    expect(label).toMatch(/12 Feb 2027.*2:00.*4:00/);
    expect(label).not.toMatch(/[^\S ]/);
  });
});
