import { normalizeUuid } from "@/lib/identity/contract";
import { workspaceEnabled, workspaceJson, workspaceResponse, workspaceRevision, workspaceSession } from "@/lib/db/local-workspace";

export async function GET(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const client = await workspaceSession();
  if (!client) return workspaceResponse({ error: "sign-in-required" }, 401);
  const target = normalizeUuid(new URL(request.url).searchParams.get("projectId"));
  if (!target) return workspaceResponse({ error: "invalid-project" }, 400);
  const { data, error } = await client.rpc("studio_get_invoices", { target });
  return error ? workspaceResponse({ error: "unavailable" }, 503) : workspaceResponse({ invoices: data });
}

export async function POST(request: Request) {
  if (!workspaceEnabled()) return workspaceResponse({ error: "not-found" }, 404);
  const client = await workspaceSession();
  if (!client) return workspaceResponse({ error: "sign-in-required" }, 401);
  const body = await workspaceJson(request);
  if (!body) return workspaceResponse({ error: "invalid-request" }, 400);
  if (body.operation === "open") {
    const target = normalizeUuid(body.projectId);
    if (!target || !workspaceRevision(body.period)) return workspaceResponse({ error: "invalid-invoice" }, 400);
    const { data, error } = await client.rpc("studio_open_invoice", { target, billing_period: body.period });
    if (error?.code === "42501") return workspaceResponse({ error: "not-found" }, 404);
    if (error) return workspaceResponse({ error: "unavailable" }, 503);
    return data ? workspaceResponse({ id: data }, 201) : workspaceResponse({ error: "invalid-period" }, 409);
  }
  const invoice = normalizeUuid(body.invoiceId);
  const event = normalizeUuid(body.eventId);
  const { sequence, version, kind, currency, amount = null } = body;
  if (!invoice || !event || !workspaceRevision(sequence) || sequence === 0 || !workspaceRevision(version) ||
      typeof kind !== "string" || !["installment", "refund", "credit", "failed", "cancelled", "renewal"].includes(kind) ||
      typeof currency !== "string" || !["AED", "INR", "USD"].includes(currency) ||
      (amount !== null && (typeof amount !== "string" || !/^[0-9]{1,13}$/.test(amount)))) {
    return workspaceResponse({ error: "invalid-event" }, 400);
  }
  const { data, error } = await client.rpc("studio_bill_event", { invoice, event, next_sequence: sequence, version, kind, currency, amount });
  if (error) return workspaceResponse({ error: "unavailable" }, 503);
  if (data === "denied") return workspaceResponse({ error: "not-found" }, 404);
  return workspaceResponse({ result: data }, data === "applied" || data === "duplicate" ? 200 : 409);
}
