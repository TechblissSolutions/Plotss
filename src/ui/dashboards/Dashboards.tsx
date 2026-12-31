'use client';
import Link from 'next/link';
import { saveBrokerProfile } from '@/app/(app)/actions';
import { slaStatus } from '@/lib/sla';
import { LEAD_LABEL, LeadsInbox } from './LeadsInbox';
import type { Lead } from '@/lib/db/contacts';
import type { Listing } from '../types';
import { AgencyTeam } from './AgencyWorkspace';
import { CloseListingButton, closureLabel } from './CloseListingButton';
import type { AgencyWorkspace } from '@/lib/db/agency';
import { isWarehouseRental } from '@/lib/warehouse';

const card = 'bg-white rounded-md border border-line p-5';
const chip = 'text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm font-tabular';
const STATUS: Record<string, string> = {
  live: 'paint-moss text-ivory', pending: 'bg-sand text-graphite', draft: 'bg-sand text-stone', sold: 'paint-graphite text-ivory', rejected: 'paint-clay text-ivory',
};

function ListingRow({ l }: { l: Listing }) {
  return (
    <div className="py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4 min-w-0">
        {l.realImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.realImageUrl} alt="" className="w-20 h-14 rounded object-cover shrink-0" />
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${chip} ${STATUS[l.status] ?? 'bg-sand'}`}>{l.status === 'sold' ? closureLabel(l) : l.status === 'pending' ? 'Under review' : l.status}</span>
            <h4 className="font-serif-headline text-base font-bold truncate">{l.title}</h4>
          </div>
          <div className="text-xs text-stone font-tabular mt-1">{l.priceDisplay} • {l.city}</div>
          {l.status === 'pending' && (() => {
            const sla = slaStatus(l.createdAt);
            return (
              <div className={`text-[11px] mt-0.5 ${sla.overdue ? 'text-clay font-semibold' : 'text-stone'}`}>
                {sla.overdue ? 'Past our usual review time' : `${sla.businessDaysLeft} business day${sla.businessDaysLeft === 1 ? '' : 's'} left for review`}
              </div>
            );
          })()}
        </div>
      </div>
      <div className="flex items-center gap-6 text-xs font-tabular">
        <div><span className="text-stone block text-[11px] uppercase">Views</span><b className="text-base">{l.viewsCount}</b></div>
        <div><span className="text-stone block text-[11px] uppercase">Leads</span><b className="text-base text-clay">{l.enquiriesCount}</b></div>
        {l.brokerId && l.status !== 'sold' && (l.industrialPlot || isWarehouseRental(l.category, l.listingType)) &&
          <Link href={`/dashboard/edit/${l.id}`} className="rounded-sm border border-line px-3 py-1.5 font-semibold">Edit listing</Link>}
        {l.status === 'live' && <Link href={`/listing/${l.slug}`} target="_blank" className="paint-graphite text-ivory px-3 py-1.5 rounded-sm">View live ↗</Link>}
        {l.status === 'live' && <CloseListingButton listing={l} />}
      </div>
    </div>
  );
}

/* ------------------------------ BROKER ------------------------------ */
type BrokerProfile = { id: string; name: string; firm_name: string | null; rera_number: string | null; verified: boolean } | null;

export function BrokerDashboard({ listings, leads, profile, name, workspace, canPost, showIdentity = true, leadsFirst = false }: {
  listings: Listing[]; leads: Lead[]; profile: BrokerProfile; name: string; workspace?: AgencyWorkspace; canPost: boolean; showIdentity?: boolean; leadsFirst?: boolean;
}) {
  const membership = workspace?.membership;
  const open = leads.filter((lead) => lead.status === 'open').length;
  const stages = ['open', 'contacted', 'visit', 'closed'] as const;
  const enquiries = <section id="agency-enquiries" className={leadsFirst ? 'bay04-decision-list scroll-mt-4' : `${card} scroll-mt-4`}>
    <h3 className="font-serif-headline text-xl font-bold pb-3 border-b border-line mb-4">{leadsFirst ? 'Agency enquiries' : 'Lead pipeline'}</h3>
    <div className={leadsFirst ? "flex flex-wrap gap-x-5 gap-y-1 mb-3" : "grid gap-4 md:grid-cols-4 mb-6"}>
      {stages.map((stage) => (
        <div key={stage} className={leadsFirst ? "" : "bg-ivory border border-line rounded-sm p-3"}>
          <div className="text-[11px] uppercase font-bold text-stone font-tabular">{LEAD_LABEL[stage]} · {leads.filter((row) => row.status === stage).length}</div>
        </div>
      ))}
    </div>
    <LeadsInbox leads={leads} team={membership?.owner ? workspace?.team : undefined} />
  </section>;
  return (
    <div className="min-w-0 space-y-5">
      {leadsFirst && enquiries}
      <section aria-label="Agency access" className="rounded-md border border-line bg-white p-4">
        {showIdentity && <h2 className="market-heading">{membership?.name || profile?.firm_name || profile?.name || 'Agency workspace'}</h2>}
        {membership && <p className="mt-1 text-sm text-stone">{membership.owner ? 'Agency owner' : membership.inventory ? 'Inventory and assigned enquiries' : 'Assigned enquiries only'} · <span className="capitalize">{membership.status}</span></p>}
        <nav aria-label="Agency tasks" className="mt-2 flex flex-wrap gap-x-4">
          <a href="#agency-enquiries" className="market-link">Enquiries{open > 0 ? ` (${open} need a reply)` : ''}</a>
          <a href="#agency-inventory" className="market-link">Listings ({listings.length})</a>
          {membership?.owner && <a href="#agency-team" className="market-link">Agency team</a>}
          {workspace && <Link href="/dashboard/invitations" className="market-link">Invitations</Link>}
        </nav>
      </section>
      {!profile?.verified && (!workspace?.membership || workspace.membership.owner) && (
        <section className="border border-clay rounded-md p-5 bg-white">
          <h3 className="font-serif-headline text-lg font-bold">{profile ? 'Verification pending' : 'Complete your broker profile'}</h3>
          <p className="text-sm text-stone mt-1">Your public profile and Verified badge go live after our team checks your RERA / agency proof.</p>
          <form action={saveBrokerProfile} className="grid gap-3 md:grid-cols-2 mt-4 text-sm">
            <label className="market-label">Your name<input name="name" required defaultValue={profile?.name ?? name} className="market-field" /></label>
            <label className="market-label">Firm or agency name<input name="firm" defaultValue={profile?.firm_name ?? ''} className="market-field" /></label>
            <label className="market-label">RERA registration number<input name="rera" defaultValue={profile?.rera_number ?? ''} className="market-field" /></label>
            <label className="market-label">Cities (comma separated)<input name="cities" className="market-field" /></label>
            <label className="market-label">Years active<input name="years" type="number" className="market-field" /></label>
            <label className="market-label md:col-span-2">Short bio<textarea name="bio" rows={2} className="market-field" /></label>
            <button className="market-primary justify-self-start md:col-span-2">{profile ? 'Update profile' : 'Submit for verification'}</button>
          </form>
        </section>
      )}
      <section id="agency-inventory" className={`${card} scroll-mt-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <h3 className="font-serif-headline text-xl font-bold">Listings</h3>
          <div className="flex gap-2 text-xs">
            {canPost && <Link href="/post-listing" className="market-primary">Add listing</Link>}
            {profile?.verified && <Link href={`/broker/${profile.id}`} target="_blank" className="border border-line px-4 py-2 rounded-sm">Public profile ↗</Link>}
          </div>
        </div>
        <div className="divide-y divide-line">
          {listings.map((l) => <ListingRow key={l.id} l={l} />)}
          {!listings.length && <p className="py-8 text-center text-sm text-stone">No listings yet.</p>}
        </div>
      </section>
      {!leadsFirst && enquiries}
      {workspace && <AgencyTeam workspace={workspace} />}
    </div>
  );
}
