import type { Listing, ListingType } from "@/ui/types";
import type { TransactionType } from "@/lib/marketplace";

export const marketTransactions = ["sale", "rent", "lease"] as const;
export const transactionDisplay: Record<TransactionType, ListingType> = { sale: "Buy", rent: "Rent", lease: "Lease" };

export function isMarketTransaction(value: string): value is TransactionType {
  return marketTransactions.some(transaction => transaction === value);
}

export function inventoryTransactions(listings: readonly Pick<Listing, "listingType">[]) {
  const active = new Set(listings.map(listing => listing.listingType));
  return marketTransactions.filter(transaction => active.has(transactionDisplay[transaction]));
}
