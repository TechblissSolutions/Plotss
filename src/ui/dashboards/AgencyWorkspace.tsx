"use client";

import { useActionState, type ReactNode } from "react";
import { changeAgencyMembership, decideAgencyInvite, sendAgencyInvite } from "@/app/(app)/agency-actions";
import type { AgencyWorkspace } from "@/lib/db/agency";
import { T } from "@/ui/content";

const initial = { ok: false, message: "" };
const button = "rounded-sm border border-line px-3 py-2 text-sm font-semibold disabled:opacity-60";
const panel = "space-y-4 rounded-md border border-line bg-white p-5";

function AgencyFeedback({ result, pending }: { result: typeof initial; pending: boolean }) {
  if (pending) return <p role="status" className="mt-2 text-sm text-stone"><T k="agency.saving">Saving…</T></p>;
  if (!result.message) return null;
  return <p role={result.ok ? "status" : "alert"} className={`mt-2 text-sm ${result.ok ? "text-moss" : "text-clay"}`}>{result.message}</p>;
}

function AgencyForm({ action, children, className }: {
  action: typeof sendAgencyInvite; children: ReactNode; className?: string;
}) {
  const [result, submit, pending] = useActionState(action, initial);
  return <form action={submit} className={className}>
    <fieldset disabled={pending} className="min-w-0 space-y-2">{children}</fieldset>
    <AgencyFeedback result={result} pending={pending} />
  </form>;
}

function Permissions({ inventory }: { inventory: boolean }) {
  return inventory
    ? <T k="agency.inventory-and-leads">Agency inventory and assigned enquiries</T>
    : <T k="agency.assigned-leads">Assigned enquiries only</T>;
}

export function AgencyInvitations({ workspace, accountId }: { workspace: AgencyWorkspace; accountId: string }) {
  const { membership, invites } = workspace;
  const [result, updateMembership, pending] = useActionState(changeAgencyMembership, initial);
  return <div className="space-y-5">
    <AgencyFeedback result={result} pending={pending} />
    {membership && <section className={panel}>
      <h2 className="font-serif-headline text-lg"><T k="agency.membership">Agency membership</T></h2>
      <p>{membership.name} · {membership.status}</p>
      <p className="text-sm text-stone">{membership.owner ? <T k="agency.owner-permissions">Agency owner</T> : <Permissions inventory={membership.inventory} />}</p>
      {!membership.owner && <form action={updateMembership}>
        <input type="hidden" name="target" value={accountId} />
        <button disabled={pending} name="operation" value="leave" className={button}><T k="agency.leave">Leave agency</T></button>
      </form>}
    </section>}
    <section className={panel}>
      <h2 className="font-serif-headline text-lg"><T k="agency.received">Received invitations</T></h2>
      {!invites.length && <p className="text-sm text-stone"><T k="agency.empty-invites">You have no agency invitations.</T></p>}
      <ul className="space-y-3">{invites.map((invite) => <li key={invite.id} className="space-y-2 rounded-sm border border-line p-3">
        <h3 className="font-semibold">{invite.agency_name}</h3>
        <p className="text-sm text-stone"><T k="agency.inviter">Invited by</T> {invite.inviter_name ?? "Agency owner"}</p>
        <p className="text-sm"><Permissions inventory={invite.inventory} /></p>
        <p className="text-sm capitalize text-stone">{invite.status} · <T k="agency.expiry">Expires</T> <time dateTime={invite.expires_at}>{invite.expires_at.slice(0, 10)}</time></p>
        <AgencyForm action={decideAgencyInvite}>{invite.status === "pending" && <>
          <input name="invite" value={invite.id} type="hidden" />
          <div className="flex flex-wrap gap-2">
            <button name="decision" value="accept" className={`${button} paint-graphite text-ivory`}><T k="agency.accept">Accept</T></button>
            <button name="decision" value="decline" className={button}><T k="agency.decline">Decline</T></button>
          </div>
        </>}</AgencyForm>
      </li>)}</ul>
    </section>
  </div>;
}

export function AgencyTeam({ workspace }: { workspace: AgencyWorkspace }) {
  const [result, updateMembership, pending] = useActionState(changeAgencyMembership, initial);
  if (!workspace.membership?.owner) return null;
  return <section className={panel} aria-label="Agency team">
    <h2 className="font-serif-headline text-xl"><T k="agency.team">Agency team</T></h2>
    <AgencyForm action={sendAgencyInvite}>
      <label className="block text-sm font-semibold">
        <T k="agency.teammate-email">Teammate email</T>
        <input name="email" type="email" required maxLength={320} className="mt-1 block w-full rounded-sm border border-line px-3 py-2 sm:max-w-sm" />
      </label>
      <label className="flex items-center gap-2 text-sm"><input name="inventory" type="checkbox" /> <T k="agency.allow-inventory">Allow agency inventory access</T></label>
      <button className={`${button} paint-graphite text-ivory`}><T k="agency.send">Send invitation</T></button>
    </AgencyForm>
    <h3 className="font-semibold"><T k="agency.current-team">Current team</T></h3>
    <AgencyFeedback result={result} pending={pending} />
    <ul className="divide-y divide-line">{workspace.team.map((member) => <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><p className="font-semibold">{member.name ?? "Team member"}</p>
        <p className="text-sm capitalize text-stone">{member.role} · {member.status}</p>
        {member.role === "staff" && <p className="text-sm"><Permissions inventory={member.inventory} /></p>}
      </div>
      {member.role !== "owner" && <form action={updateMembership}>
        <input type="hidden" name="target" value={member.id} />
        <fieldset disabled={pending} className="flex flex-wrap gap-2">
          {member.status === "active"
            ? <button name="operation" value="suspend" className={button}><T k="agency.suspend">Suspend membership</T></button>
            : <button name="operation" value="restore" className={button}><T k="agency.restore">Restore membership</T></button>}
          <button name="operation" value="revoke" className={`${button} text-clay`}><T k="agency.revoke">Revoke membership</T></button>
        </fieldset>
      </form>}
    </li>)}</ul>
    <h3 className="font-semibold"><T k="agency.sent">Sent invitations</T></h3>
    {!workspace.sent.length && <p className="text-sm text-stone"><T k="agency.none-sent">No invitations have been sent.</T></p>}
    <ul className="divide-y divide-line">{workspace.sent.map((invite) => <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><p className="font-semibold">{invite.recipient_name ?? "Invited account"}</p>
        <p className="text-sm capitalize text-stone">{invite.status} · <T k="agency.expiry">Expires</T> <time dateTime={invite.expires_at}>{invite.expires_at.slice(0, 10)}</time></p>
      </div>
      <AgencyForm action={decideAgencyInvite}>{invite.status === "pending" && <>
        <input type="hidden" name="invite" value={invite.id} />
        <button name="decision" value="cancel" className={button}><T k="agency.cancel">Cancel invitation</T></button>
      </>}</AgencyForm>
    </li>)}</ul>
  </section>;
}
