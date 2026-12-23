"use server";

import { redirect } from "next/navigation";
import { createReport } from "@/lib/db/reports";
import { getSession } from "@/lib/session";
import { COMPLAINT_EVIDENCE_LIMIT, evidenceType } from "@/lib/complaint-evidence";
import { normalizeUuid } from "@/lib/identity/contract";
import {
  REPORT_CATEGORIES, REPORT_SEVERITIES,
  validateDescription, validateReporterEmail,
  type ReportCategory, type ReportSeverity,
} from "@/lib/reports-machine";

const s = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);

export async function submitReportAction(
  _prev: { error?: string } | null,
  f: FormData,
): Promise<{ error?: string } | null> {
  const category = s(f, "category", 40) as ReportCategory;
  const description = s(f, "description", 5500);
  const reporterEmail = s(f, "reporter_email", 320);
  const propertyId = normalizeUuid(f.get("property_id"));
  const reportedUserId = normalizeUuid(f.get("reported_user_id"));
  const attempt = normalizeUuid(f.get("attempt"));
  if (!attempt) return { error: "Reload the form and try again." };

  if (!REPORT_CATEGORIES.includes(category)) return { error: "Invalid category." };

  const descResult = validateDescription(description);
  if (!descResult.ok) return { error: descResult.error };

  if (reporterEmail) {
    const emailResult = validateReporterEmail(reporterEmail);
    if (!emailResult.ok) return { error: emailResult.error };
  }

  if (!propertyId && !reportedUserId) {
    return { error: "Please specify what you are reporting (a listing or a user)." };
  }
  if (["unavailable", "price_differs", "details_incorrect"].includes(category) && !propertyId) {
    return { error: "Open this report from the listing you want to report." };
  }

  const session = await getSession();
  const file = f.get("evidence");
  let attachment: Parameters<typeof createReport>[2] = null;
  if (file instanceof File && file.size > 0) {
    if (!session) return { error: "Sign in to attach evidence, or submit the report without a file." };
    if (file.size > COMPLAINT_EVIDENCE_LIMIT) return { error: "Evidence must be 768 KB or smaller." };
    const data = new Uint8Array(await file.arrayBuffer());
    const format = evidenceType(data);
    if (!format || format.type !== file.type) return { error: "Choose a PNG, JPEG, WebP or PDF file." };
    attachment = { ...format, data };
  }

  const severity: ReportSeverity =
    REPORT_SEVERITIES.includes(s(f, "severity", 20) as ReportSeverity)
      ? (s(f, "severity", 20) as ReportSeverity)
      : "medium";

  const result = await createReport(attempt, {
    category,
    description,
    severity,
    property_id: propertyId,
    reported_user_id: reportedUserId,
    reporter_id: session?.id ?? null,
    reporter_email: session ? null : (reporterEmail || null),
  }, attachment);

  if (!result) return { error: "We could not submit your report. Please try again." };
  if ("rateLimited" in result) {
    return { error: "You have submitted too many reports recently. Please wait 24 hours before submitting again." };
  }
  if ("pending" in result) return { error: "Your report was saved. Retry with the same details to finish the evidence upload." };
  if ("conflict" in result) return { error: "This report was saved with different details. Reload to start another report." };

  redirect(`/report/submitted?ref=${result.ref}`);
}
