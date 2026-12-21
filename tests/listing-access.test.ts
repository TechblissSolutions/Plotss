import { describe, expect, it } from "vitest";
import { canManageListing } from "../src/lib/listing-access";

describe("listing management authorization", () => {
  const seller = { id: "seller", isAdmin: false, isBrokerStaff: false };
  const agencyListing = { owner_id: "seller", broker_id: "agency-a" };

  it("allows an independent owner and denies another signed-in user", () => {
    const ownedListing = { owner_id: seller.id, broker_id: null };
    expect(canManageListing(seller, ownedListing)).toBe(true);
    expect(canManageListing({ ...seller, id: "other" }, ownedListing)).toBe(false);
  });

  it("requires active matching agency membership even for the original poster", () => {
    expect(canManageListing(seller, agencyListing)).toBe(false);
    expect(canManageListing({ ...seller, brokerId: "agency-a" }, agencyListing)).toBe(false);
    expect(canManageListing({ ...seller, isBrokerStaff: true, brokerId: "agency-b" }, agencyListing)).toBe(false);
    expect(canManageListing({ ...seller, id: "staff", isBrokerStaff: true, brokerId: "agency-a" }, agencyListing)).toBe(true);
  });

  it("allows a platform admin to manage agency inventory", () => {
    expect(canManageListing({ ...seller, id: "moderator", isAdmin: true }, agencyListing)).toBe(true);
  });
});
