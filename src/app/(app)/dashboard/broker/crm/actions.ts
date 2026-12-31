"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { workspaceEnabled, workspaceRevision } from "@/lib/db/local-workspace";
import { normalizeUuid } from "@/lib/identity/contract";
import { createSessionClient } from "@/lib/supabase/server";
import { isCrmStage } from "@/modules/crm/pipeline";

const route = "/dashboard/broker/crm";

export async function saveCrmFilter(agency: string, form: FormData) {
  const session = workspaceEnabled() ? await getSession(false) : null;
  const stage = form.get("stage");
  if (!session || session.brokerId !== agency || (stage !== "" && !isCrmStage(stage))) redirect(route);
  const { data } = await (await createSessionClient()).rpc("crm_set_filter", { agency, stage: stage || null, mine: form.get("mine") === "on" });
  redirect(data ? route : `${route}?status=unavailable`);
}

export async function saveCrmLead(agency: string, lead: string, expected: number, assignedVersion: number, event: string, page: number, form: FormData) {
  const session = workspaceEnabled() ? await getSession(false) : null;
  const destination = (status: string) => `${route}?page=${page}&lead=${lead}&status=${status}`;
  if (!session || session.brokerId !== agency || !normalizeUuid(lead) || !normalizeUuid(event) ||
      !workspaceRevision(expected) || !workspaceRevision(assignedVersion)) redirect(route);
  const stage = form.get("stage");
  const note = form.get("note");
  const reason = form.get("reason");
  const followUp = form.get("followup");
  if (!isCrmStage(stage) || typeof note !== "string" || note.length > 1500 || typeof reason !== "string" || reason.length > 400 ||
      typeof followUp !== "string" || (stage === "lost" && !reason.trim())) redirect(destination("invalid"));
  let nextAction: string | null = null;
  if (followUp) {
    const date = new Date(`${followUp}:00Z`);
    if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 16) !== followUp) redirect(destination("invalid"));
    nextAction = date.toISOString();
  }
  const { data, error } = await (await createSessionClient()).rpc("crm_change_lead", {
    target: lead, event, expected, assigned_version: assignedVersion,
    next_stage: stage, next_action: nextAction, reason, note,
  });
  redirect(destination(error ? "unavailable" : data === "applied" || data === "duplicate" ? "saved" : data === "denied" ? "denied" : "stale"));
}
