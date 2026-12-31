"use server";

import { redirect } from "next/navigation";
import { workspaceSession, workspaceRevision } from "@/lib/db/local-workspace";
import { normalizeUuid } from "@/lib/identity/contract";
import { validMiniSiteSlug } from "@/modules/studio/mini-sites";

export async function changeSitePreview(slug: string, project: string, revision: number, form: FormData) {
  if (!validMiniSiteSlug(slug, []) || !normalizeUuid(project) || !workspaceRevision(revision) || revision === 0) redirect("/settings");
  const client = await workspaceSession();
  if (!client) redirect("/login");
  const operation = form.get("operation");
  if (operation !== "open" && operation !== "close") redirect("/settings");
  const { data: site } = await client.rpc("studio_get_site", { slug, requested_revision: revision, published: false });
  const result = site?.projectId === project ? await client.rpc("studio_change_preview", {
    project, revision, open_preview: operation === "open",
  }) : null;
  redirect(`/studio/site/${slug}/preview?project=${project}&revision=${revision}${result?.data ? "" : "&failed=1"}`);
}

export async function submitSiteEnquiry(slug: string, revision: number, event: string, form: FormData) {
  if (!validMiniSiteSlug(slug, []) || !workspaceRevision(revision) || revision === 0 || !normalizeUuid(event)) redirect("/search");
  const client = await workspaceSession();
  if (!client) redirect("/login");
  const message = form.get("message");
  const result = typeof message === "string" && message.trim().length > 0 && message.length <= 1200 && form.get("consent") === "on"
    ? await client.rpc("studio_submit_site_enquiry", { site_slug: slug, site_revision: revision, event, message }) : null;
  redirect(`/studio/site/${slug}?enquiry=${result?.data ? "received" : "unavailable"}`);
}
