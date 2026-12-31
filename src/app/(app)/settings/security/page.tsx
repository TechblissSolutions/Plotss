import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { clerkRuntime } from "@/lib/identity/runtime";
import { getSession } from "@/lib/session";
import { createSessionClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { SecurityForm } from "./SecurityForm";
import { endPlotssSession } from "./actions";

export const metadata = { title: "Account security", robots: { index: false, follow: false } };

type DeviceSession = { id: string; started_at: string; current_device: boolean | null };
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export default async function AccountSecurity({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  if (!isSupabaseConfigured || clerkRuntime()) notFound();
  const session = await getSession();
  if (!session) redirect("/login");
  const client = await createSessionClient();
  const [factors, level, devices, feedback] = await Promise.all([
    client.auth.mfa.listFactors(), client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.rpc("plotss_list_own_sessions"), searchParams,
  ]);
  const verified = level.data?.currentLevel === "aal2";
  const requiresVerification = level.data?.nextLevel === "aal2" && !verified;
  return <main className="mx-auto max-w-2xl px-4 py-10">
    <Link href="/settings" className="market-link text-sm">Account settings</Link>
    <section className="mt-4 rounded-xl border border-line bg-white p-6">
      <h1 className="font-serif-headline text-2xl font-bold text-graphite">Account security</h1>
      {factors.error || level.error ? <p role="alert">Account security is unavailable. Try again.</p> : <>
        <p className="mt-1 text-sm text-stone">{verified ? "This session is verified with your authenticator." : "Use an authenticator to verify this session."}</p>
        <SecurityForm factors={factors.data.totp.map((factor, index) => ({ id: factor.id, label: factor.friendly_name || `Authenticator ${index + 1}` }))} verified={verified} />
        {session.isAdmin && <Link href="/admin" className="market-link mt-4 inline-block text-sm">Admin panel</Link>}
      </>}
    </section>
    <section className="mt-4 rounded-xl border border-line bg-white p-6" aria-labelledby="plotss-sessions">
      <h2 id="plotss-sessions" className="text-lg font-semibold">Plotss sessions</h2>
      <p className="mt-1 text-sm text-stone">Ending a session removes its access to Plotss. Dates are shown in UTC.</p>
      {feedback.session === "ended" && <p role="status" className="mt-2 text-sm">Plotss access ended for that session.</p>}
      {feedback.session === "unavailable" && <p role="alert" className="mt-2 text-sm">That session could not be ended. Refresh and try again.</p>}
      {requiresVerification ? <p className="mt-3 text-sm">Verify this device with your authenticator to manage sessions.</p> :
        devices.error || level.error ? <p role="alert" className="mt-3 text-sm">Sessions are temporarily unavailable.</p> :
        !devices.data?.length ? <p className="mt-3 text-sm">No manageable sessions are available.</p> :
        <ul className="mt-3 divide-y divide-line">
          {(devices.data as DeviceSession[]).map((device) => <li key={device.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm font-semibold">{device.current_device ? "This device" : "Other session"}</p>
              <time dateTime={device.started_at} className="text-sm text-stone">{dateFormat.format(new Date(device.started_at))} UTC</time>
            </div>
            <form action={endPlotssSession}>
              <input type="hidden" name="sessionId" value={device.id} />
              <button type="submit" className="rounded-md border border-line px-3 py-2 text-sm font-medium">{device.current_device ? "Sign out on this device" : "End session"}</button>
            </form>
          </li>)}
        </ul>}
    </section>
  </main>;
}
