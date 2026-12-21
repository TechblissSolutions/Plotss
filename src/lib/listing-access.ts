import type { Session } from "@/lib/types";

export function canManageListing(
  account: Pick<Session, "id" | "isAdmin" | "isBrokerStaff" | "brokerId" | "agencyInventory">,
  listing: { owner_id: string | null; broker_id: string | null },
) {
  if (account.isAdmin) return true;
  if (listing.broker_id) return account.isBrokerStaff && account.agencyInventory !== false && account.brokerId === listing.broker_id;
  return listing.owner_id === account.id;
}
