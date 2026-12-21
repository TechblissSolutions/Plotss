import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getAgencyWorkspace } from "@/lib/db/agency";
import { AgencyInvitations } from "@/ui/dashboards/AgencyWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agency invitations" };

export default async function InvitationsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.agencyPermissions) notFound();
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
    <h1 className="font-serif-headline text-3xl">Agency invitations</h1>
    <AgencyInvitations workspace={await getAgencyWorkspace()} accountId={session.id} />
  </main>;
}
