import { notFound, redirect } from "next/navigation";
import { SignOutButton } from "@/components/SignOutButton";
import { currentClerkSession } from "@/lib/identity/clerk-session";
import { clerkRuntime } from "@/lib/identity/runtime";
import { refreshClerkInviteContact } from "@/lib/identity/clerk-invite-contact";
import { dashboardPath, getSession } from "@/lib/session";
import { setUpClerkAccount } from "./actions";

export const metadata = { title: "Set up your Plotss account", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const errors: Record<string, string> = {
  proof: "We could not verify your account. Check your details and try again.",
  link: "We could not set up your account. If you already use Plotss, sign in with your existing account below.",
  retry: "Too many attempts. Wait a minute and try again.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!clerkRuntime()) notFound();
  if (!(await currentClerkSession())) redirect("/login");
  const session = await getSession();
  if (session) {
    if (session.agencyPermissions) await refreshClerkInviteContact(session.id);
    redirect(dashboardPath(session.role));
  }
  const { error } = await searchParams;
  return <main className="mx-auto w-full max-w-lg space-y-6 px-4 py-12">
    <h1 className="text-3xl">Set up your Plotss account</h1>
    {error && errors[error] && <p role="alert" className="text-clay">{errors[error]}</p>}
    <form action={setUpClerkAccount} className="space-y-3 rounded-lg border border-line bg-white p-5">
      <h2 className="text-lg">New to Plotss?</h2>
      <button name="intent" value="create" className="paint-graphite rounded-md px-4 py-2 text-ivory">Create buyer account</button>
    </form>
    <form action={setUpClerkAccount} className="space-y-3 rounded-lg border border-line bg-white p-5">
      <h2 className="text-lg">Already use Plotss?</h2>
      <label className="block">Existing email <input type="email" name="email" autoComplete="username" className="mt-1 block w-full rounded-md border border-line px-3 py-2" /></label>
      <label className="block">Existing password <input type="password" name="password" autoComplete="current-password" className="mt-1 block w-full rounded-md border border-line px-3 py-2" /></label>
      <p className="text-sm text-stone">If you already signed in with Supabase in this browser, leave both fields empty.</p>
      <button name="intent" value="link" className="paint-graphite rounded-md px-4 py-2 text-ivory">Link existing account</button>
    </form>
    <SignOutButton />
  </main>;
}
