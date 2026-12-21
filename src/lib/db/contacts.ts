import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { createSessionClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/types";
import { NCR_DEMO_LISTINGS } from "@/ui/data/demoNcr";
import { getFeatures } from "@/lib/features";
import { notify, notifyMany } from "@/lib/notify";
import { getAvailableListingOwner, isDbReady } from "./listings";
import type { AskingTerms, BuyerEnquiry, EnquiryInput, EnquiryResult, VisitDetails } from "@/lib/marketplace";

/** Max distinct contacts one account may unlock per rolling 24h — stops a logged-in scraper harvesting every number. */
export const UNLOCK_LIMIT_PER_DAY = 20;
export const ENQUIRY_LIMIT_PER_DAY = 10;

export type Contact = { name: string; phone: string; ownerType: string };
export type RevealResult = ({ ok: true } & Contact) | { ok: false; error: string };

export const unlocksUsedToday = async (userId: string): Promise<number> => {
  if (!(await isDbReady())) return 0;
  const { count } = await createServiceClient().from("enquiries").select("id", { count: "exact", head: true }).eq("buyer_id", userId).eq("kind", "unlock").gte("created_at", since());
  return count ?? 0;
};

const since = () => new Date(Date.now() - 24 * 3600 * 1000).toISOString();

export async function revealContact(propertyId: string, session: Session): Promise<RevealResult> {
  if (!(await isDbReady())) {
    const l = NCR_DEMO_LISTINGS.find((x) => x.id === propertyId);
    return l ? { ok: true, name: l.ownerFullName, phone: l.ownerPhone, ownerType: l.ownerType } : { ok: false, error: "Listing not found" };
  }
  const member = await createSessionClient();
  const { data: revealed, error: revealError } = await member.rpc("marketplace_reveal_contact", { listing: propertyId });
  if (!revealError) {
    if (revealed?.code === "ok") return { ok: true, name: revealed.name, phone: revealed.phone, ownerType: revealed.ownerType };
    return { ok: false, error: revealed?.code === "limit" ? "Daily contact unlock limit reached. Try again tomorrow." : "Contact not available for this listing" };
  }
  if (revealError.code !== "PGRST202") return { ok: false, error: "Could not unlock this contact. Try again." };
  const svc = createServiceClient();

  if (!(await getAvailableListingOwner(propertyId))) return { ok: false, error: "Listing not available" };

  const { data: existing } = await svc
    .from("enquiries").select("id").eq("buyer_id", session.id).eq("property_id", propertyId).eq("kind", "unlock").limit(1);
  if (!existing?.length) {
    const { count } = await svc
      .from("enquiries").select("id", { count: "exact", head: true })
      .eq("buyer_id", session.id).eq("kind", "unlock").gte("created_at", since());
    const limit = (await getFeatures()).unlockLimitPerDay;
    if ((count ?? 0) >= limit) {
      return { ok: false, error: `Daily limit of ${limit} contact unlocks reached. Try again tomorrow.` };
    }
    const { error } = await svc.from("enquiries").insert({ buyer_id: session.id, property_id: propertyId, kind: "unlock", message: "Contact unlocked" });
    if (error) return { ok: false, error: "Could not unlock, try again" };
  }

  const { data: c } = await svc.from("listing_contacts").select("name,phone,owner_type").eq("property_id", propertyId).maybeSingle();
  if (!c) return { ok: false, error: "Contact not available for this listing" };
  return { ok: true, name: c.name, phone: c.phone, ownerType: c.owner_type ?? "Direct Owner" };
}

export async function hasUnlockedListing(userId: string, propertyId: string): Promise<boolean> {
  if (!(await isDbReady())) return false;
  const { data } = await createServiceClient()
    .from("enquiries").select("id").eq("buyer_id", userId).eq("property_id", propertyId).eq("kind", "unlock").limit(1);
  return Boolean(data?.length);
}

export async function createEnquiry(propertyId: string, session: Session, message: string, visitDate?: string) {
  const text = message.trim().slice(0, 1000);
  if (text.length < 3) return { ok: false as const, error: "Write a short message" };
  const date = visitDate && /^\d{4}-\d{2}-\d{2}$/.test(visitDate) ? visitDate : null;
  if (!(await isDbReady())) return { ok: true as const };
  const prop = await getAvailableListingOwner(propertyId);
  if (!prop) return { ok: false as const, error: "Listing not available" };
  const svc = createServiceClient();
  const { count } = await svc
    .from("enquiries").select("id", { count: "exact", head: true })
    .eq("buyer_id", session.id).eq("kind", "enquiry").gte("created_at", since());
  if ((count ?? 0) >= ENQUIRY_LIMIT_PER_DAY) return { ok: false as const, error: "Too many enquiries today. Try again tomorrow." };
  const { error } = await svc.from("enquiries").insert({ buyer_id: session.id, property_id: propertyId, kind: "enquiry", message: text, visit_date: date });
  if (error) return { ok: false as const, error: "Could not send enquiry" };
  if (prop.broker_id) {
    await notifyMany(await activeAgencyStaffIds(prop.broker_id, true), {
      title: "New enquiry on your listing",
      body: `${session.name || "A buyer"} is interested in "${prop.title}".`,
      link: "/dashboard/broker",
    });
  } else if (prop.owner_id) {
    await notify({
      userId: prop.owner_id,
      title: "New enquiry on your listing",
      body: `${session.name || "A buyer"} is interested in "${prop.title}".`,
      link: "/dashboard/seller",
    });
  }
  await notify({
    userId: session.id, title: "We've received your enquiry",
    body: `Your message about "${prop.title}" has been sent.`,
    link: "/dashboard/buyer",
  });
  return { ok: true as const };
}

export async function submitMarketplaceEnquiry(propertyId: string, session: Session, input: EnquiryInput): Promise<EnquiryResult> {
  if (!(await isDbReady())) return { ok: true, demo: true };
  const client = await createSessionClient();
  const { data, error } = await client.rpc("marketplace_submit_enquiry", {
    listing: propertyId, submission: input.submission, request: input.type, note: input.note,
    terms_version: input.termsVersion, starts: input.starts, ends: input.ends, consent: input.consent,
  });
  if (error?.code === "PGRST202" && input.termsVersion === null) {
    const date = input.starts ? new Date(Date.parse(input.starts) + 330 * 60_000).toISOString().slice(0, 10) : undefined;
    return createEnquiry(propertyId, session, input.note, date);
  }
  if (error) return { ok: false, error: "Could not save this request. Retry this same submission." };
  if (data?.code === "ok") return { ok: true, id: data.id, state: data.state };
  if (data?.code === "terms_changed") return { ok: false, error: "The asking terms changed. Review the updated terms before submitting.", terms: data.terms as AskingTerms };
  const messages: Record<string, string> = {
    unavailable: "This listing is unavailable.",
    limit: "You reached today's enquiry limit.",
    invalid: "Add a short note and agree to share your account phone.",
    time_invalid: "Choose a future visit window in India time.",
    phone_required: "Add your phone number to your account before sharing a request.",
    reused: "This submission already saved different details. Check My enquiries and visits.",
  };
  return { ok: false, error: messages[data?.code] ?? "Could not save this request. Retry this same submission." };
}

export async function buyerEnquiries(): Promise<BuyerEnquiry[] | null> {
  if (!(await isDbReady())) return [];
  const client = await createSessionClient();
  const { data, error, status } = await client.rpc("marketplace_buyer_enquiries", {}, { get: true });
  if (error?.code === "PGRST202") return [];
  if (error && status === 0) return null;
  if (error) {
    const code = /^[A-Z0-9]{5,10}$/.test(error.code) ? error.code : "transport";
    throw new Error(`Could not load your enquiries (${code}).`);
  }
  return (data ?? []) as BuyerEnquiry[];
}

export async function activeAgencyStaffIds(brokerId: string, ownersOnly = false): Promise<string[]> {
  const { data } = await createServiceClient().from("account_capabilities")
    .select("*, profile:profiles!inner(id), agency:broker_profiles!inner(id)")
    .eq("broker_id", brokerId).eq("is_broker_staff", true).eq("agency.status", "active")
    .is("profile.deleted_at", null).is("profile.suspended_at", null);
  return (data ?? []).filter((member) => (!member.agency_status || member.agency_status === "active") &&
    (!ownersOnly || member.agency_role === "owner")).map((member) => member.user_id);
}

export async function unlockedPropertyIds(userId: string): Promise<string[]> {
  if (!(await isDbReady())) return [];
  const { data } = await createServiceClient().from("enquiries").select("property_id").eq("buyer_id", userId).eq("kind", "unlock");
  return [...new Set((data ?? []).map((r) => r.property_id as string))];
}

export async function unlockedContacts(availableIds: string[]) {
  if (!availableIds.length) return new Map<string, { name: string; phone: string }>();
  const client = await createSessionClient();
  const visible = await client.rpc("marketplace_unlocked_contacts");
  const { data, error } = visible.error?.code === "PGRST202"
    ? await createServiceClient().from("listing_contacts").select("property_id,name,phone").in("property_id", availableIds)
    : visible;
  if (error) throw new Error("Could not load unlocked contacts.");
  const rows = (data ?? []) as { property_id: string; name: string; phone: string }[];
  return new Map(rows.map(({ property_id, name, phone }) => [property_id, { name, phone }]));
}

export type Lead = { id: string; listingId: string; listingTitle: string; buyerName: string; buyerPhone: string; message: string; at: string; kind: string; visitDate: string | null; status: string; assigneeId?: string | null; assigneeName?: string | null; assignmentVersion?: number; visit?: VisitDetails };

type InboxRow = {
  id: string; listing_id: string; listing_title: string; buyer_name: string | null; buyer_phone: string | null;
  message: string | null; created_at: string; kind: string; visit_date: string | null; status: string;
  assignee_id: string | null; assignee_name: string | null; assignment_version: number;
};

export async function scopedLeadInbox(agencyId: string | null, legacyOwnerId?: string): Promise<Lead[]> {
  const client = await createSessionClient();
  const { data, error } = await client.rpc("plotss_lead_inbox", { agency: agencyId });
  if (error?.code === "PGRST202" && !agencyId && legacyOwnerId) return leadsForOwner(legacyOwnerId);
  if (error) throw new Error("Could not load your enquiry inbox.");
  const rows = (data ?? []) as InboxRow[];
  const visits = new Map<string, VisitDetails>();
  if (rows.length) {
    const { data: details, error: detailError } = await client.rpc("marketplace_visit_details", { leads: rows.map((row) => row.id) });
    if (detailError && detailError.code !== "PGRST202") throw new Error("Could not load visit details.");
    for (const visit of (details ?? []) as VisitDetails[]) visits.set(visit.id, visit);
  }
  return rows.map((row) => ({
    id: row.id, listingId: row.listing_id, listingTitle: row.listing_title,
    buyerName: row.kind === "unlock" ? "A visitor" : row.buyer_name ?? "Buyer",
    buyerPhone: row.kind === "unlock" ? "" : row.buyer_phone ?? "", message: row.message ?? "", visit: visits.get(row.id),
    at: row.created_at, kind: row.kind, visitDate: row.visit_date, status: row.status,
    ...(agencyId ? { assigneeId: row.assignee_id, assigneeName: row.assignee_name, assignmentVersion: row.assignment_version } : {}),
  }));
}

/** The pre-agency schema still needs its original personal seller read. */
async function leadsForOwner(userId: string): Promise<Lead[]> {
  const { data: props } = await createServiceClient().from("properties").select("id,title").eq("owner_id", userId).is("broker_id", null);
  return leadsForProperties(props ?? []);
}

async function leadsForProperties(props: { id: string; title: string }[]): Promise<Lead[]> {
  const ids = props.map((p) => p.id);
  if (!ids.length) return [];
  const svc = createServiceClient();
  const { data } = await svc
    .from("enquiries").select("id,property_id,message,kind,visit_date,status,created_at,buyer:profiles(full_name,phone)")
    .in("property_id", ids).eq("kind", "enquiry").order("created_at", { ascending: false }).limit(200);
  const title = new Map(props.map((p) => [p.id, p.title]));
  return (data ?? []).map((e: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: e.id, listingId: e.property_id, listingTitle: title.get(e.property_id) ?? "",
    buyerName: e.kind === "unlock" ? "A visitor" : e.buyer?.full_name ?? "Buyer",
    buyerPhone: e.kind === "unlock" ? "" : e.buyer?.phone ?? "",
    message: e.message ?? "", at: e.created_at, kind: e.kind, visitDate: e.visit_date, status: e.status ?? "open",
  }));
}
