import { redirect } from "next/navigation";
import { workspaceSession } from "@/lib/db/local-workspace";

const channels = [
  ["in-app", "Plotss inbox"],
  ["mail-sink", "Local email sink"],
  ["sms-double", "Local SMS simulator"],
  ["whatsapp-double", "Local WhatsApp simulator"],
  ["push-double", "Local push simulator"],
] as const;

async function saveChannels(form: FormData) {
  "use server";
  const client = await workspaceSession();
  if (!client) redirect("/login");
  const requested = form.getAll("channels");
  if (requested.some(channel => !channels.some(([id]) => channel === id))) redirect("/settings?notices=unavailable");
  const { data, error } = await client.rpc("crm_set_notice_channels", { requested });
  redirect(`/settings?notices=${data && !error ? "saved" : "unavailable"}#notification-preferences`);
}

export async function NotificationPreferences({ status }: { status?: string }) {
  const client = await workspaceSession();
  if (!client) return null;
  const { data, error } = await client.rpc("crm_notice_settings");
  if (error || !Array.isArray(data?.channels)) return null;
  return <section id="notification-preferences" className="mt-4 rounded-xl border border-line bg-white p-6">
    <h2 className="text-sm font-semibold">Notification preferences</h2>
    <p className="mt-1 text-sm text-stone">Choose where local CRM reminders appear. Test channels record receipts inside the disposable database.</p>
    {status === "saved" && <p className="mt-2 text-sm" role="status">Notification preferences saved.</p>}
    {status === "unavailable" && <p className="mt-2 text-sm" role="alert">The preferences could not be saved.</p>}
    <form action={saveChannels} className="mt-3">
      <fieldset className="mb-3 grid gap-2 text-sm">
        <legend className="mb-2 font-semibold">Reminder channels</legend>
        {channels.map(([id, label]) => <label className="flex items-center gap-2" key={id}>
          <input type="checkbox" name="channels" value={id} defaultChecked={data.channels.includes(id)} />{label}
        </label>)}
      </fieldset>
      <button type="submit" className="market-secondary">Save notification preferences</button>
    </form>
  </section>;
}
