"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AgencyWorkspace } from "@/lib/db/agency";
import { normalizeUuid } from "@/lib/identity/contract";
import { agencyContextMarker, workspaceEnabled } from "@/lib/local-continuation";
import { getSession } from "@/lib/session";
import { createSessionClient } from "@/lib/supabase/server";

type Result = { ok: boolean; message: string };
const denied: Result = { ok: false, message: "This action is unavailable for your account." };
const success = (message: string): Result => {
  revalidatePath("/dashboard/broker");
  revalidatePath("/dashboard/invitations");
  return { ok: true, message };
};

export async function selectAgencyContext(form: FormData) {
  const session = workspaceEnabled() ? await getSession(false) : null;
  const choice = form.get("agency");
  const agency = normalizeUuid(choice);
  if (!session || (choice !== "" && !agency)) redirect("/settings?agency=unavailable");
  const { data } = await (await createSessionClient()).rpc("agency_select_session", { agency });
  if (data !== true) redirect("/settings?agency=unavailable");
  // This browser cache marker carries no account or authorization data.
  (await cookies()).set(agencyContextMarker, crypto.randomUUID(), { path: "/", sameSite: "strict" });
  revalidatePath("/dashboard/broker");
  redirect(agency ? "/dashboard/broker" : "/settings");
}

export async function sendAgencyInvite(_: Result, form: FormData): Promise<Result> {
  const session = await getSession();
  if (!session?.agencyOwner) return denied;
  const email = form.get("email");
  if (typeof email !== "string" || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return { ok: false, message: "Enter a valid email address." };
  }
  const client = await createSessionClient();
  const { error } = await client.rpc("agency_create_invitation", { address: email, inventory: form.get("inventory") === "on" });
  return error ? denied : success("If the account can be invited, the invitation will appear in its Plotss inbox.");
}

export async function decideAgencyInvite(_: Result, form: FormData): Promise<Result> {
  const session = await getSession();
  const invite = normalizeUuid(form.get("invite"));
  const decision = form.get("decision");
  if (!session?.agencyPermissions || !invite || typeof decision !== "string" || !["accept", "decline", "cancel"].includes(decision)) return denied;
  const client = await createSessionClient();
  const { error, data } = await client.rpc("agency_decide_invitation", { invite, decision });
  if (error) return denied;
  switch (data) {
    case "accepted": return success("Invitation accepted.");
    case "declined": return success("Invitation declined.");
    case "cancelled": return success("Invitation cancelled.");
    case "expired": return { ok: false, message: "This invitation has expired. Ask the agency owner for a new one." };
    case "conflict": return { ok: false, message: "This invitation conflicts with your existing membership or sign-in method." };
    default: return denied;
  }
}

export async function changeAgencyMembership(_: Result, form: FormData): Promise<Result> {
  const session = await getSession();
  const target = normalizeUuid(form.get("target"));
  const operation = form.get("operation");
  if (!session?.agencyPermissions || !target || typeof operation !== "string" || !["leave", "revoke", "suspend", "restore"].includes(operation)) return denied;
  const client = await createSessionClient();
  const { error } = await client.rpc("agency_change_membership", { target, operation });
  if (error?.code === "23514") return { ok: false, message: "Assign a successor before removing the final owner." };
  if (error) return denied;
  if (operation === "restore") {
    const { data } = await client.rpc("agency_workspace");
    const member = (data as AgencyWorkspace | null)?.team.find((item) => item.id === target);
    if (member?.status !== "active") {
      revalidatePath("/dashboard/broker");
      return { ok: false, message: "The teammate still has restricted access. Review their account status." };
    }
  }
  return success("Agency membership updated.");
}

export async function assignAgencyLead(_: Result, form: FormData): Promise<Result> {
  const session = await getSession();
  const lead = normalizeUuid(form.get("lead"));
  const rawAssignee = form.get("assignee");
  const assignee = rawAssignee === "" ? null : normalizeUuid(rawAssignee);
  const rawVersion = form.get("version");
  const version = typeof rawVersion === "string" && /^\d+$/.test(rawVersion) ? Number(rawVersion) : -1;
  if (!session?.agencyOwner || !lead || (rawAssignee !== "" && !assignee) || version < 0 || version > 2147483647) return denied;
  const client = await createSessionClient();
  const { error, data } = await client.rpc("agency_assign_enquiry", { lead, assignee, expected_version: version });
  if (error) return denied;
  if (data === "ok") return success("Enquiry assignment saved.");
  if (data === "conflict") {
    revalidatePath("/dashboard/broker");
    return { ok: false, message: "This enquiry changed. Review the current assignment and try again." };
  }
  return { ok: false, message: "That teammate is unavailable for assignment." };
}
