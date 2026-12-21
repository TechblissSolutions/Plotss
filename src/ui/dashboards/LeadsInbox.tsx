'use client';
import React, { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Phone } from 'lucide-react';
import { setLeadStatus } from '@/app/(app)/actions';
import { assignAgencyLead } from '@/app/(app)/agency-actions';
import type { AgencyMember } from '@/lib/db/agency';
import type { Lead } from '@/lib/db/contacts';
import { timeAgo } from '@/lib/time';
import { VisitControls } from './VisitControls';

export const LEAD_LABEL: Record<string, string> = { open: 'New', contacted: 'Contacted', visit: 'Visit follow-up', closed: 'Closed' };
const FILTERS = ['open', 'contacted', 'visit', 'closed', 'all'] as const;

const waLink = (phone: string, listing: string) => {
  const d = phone.replace(/\D/g, '');
  if (!d) return '';
  return `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(`Hello, thank you for your interest in "${listing}" on PLOTSS.`)}`;
};

function hasFutureVisit(visit: Lead['visit']): boolean {
  return Boolean(visit?.start && Date.parse(visit.start) > Date.now() &&
    (visit.state === 'requested' || visit.state === 'confirmed' || visit.state === 'reconfirmation'));
}

/** An agency owner can route a lead without changing the buyer's visit. */
function Assignment({ lead, team }: { lead: Lead; team: AgencyMember[] }) {
  const [result, submit, pending] = useActionState(assignAgencyLead, { ok: false, message: '' });
  return <form action={submit} className="mt-3 space-y-2 border-t border-line pt-3">
    <input type="hidden" name="lead" value={lead.id} />
    <input type="hidden" name="version" value={lead.assignmentVersion} />
    <div className="flex flex-wrap items-end gap-2">
      <label className="block text-xs font-semibold">Responsible teammate
        <select key={lead.assignmentVersion} name="assignee" defaultValue={lead.assigneeId ?? ''} className="mt-1 block w-full max-w-52 rounded-sm border border-line px-2 py-2 text-sm">
          <option value="">Unassigned (owner queue)</option>
          {team.filter((member) => member.status === 'active').map((member) => <option key={member.id} value={member.id}>{member.name ?? 'Team member'}</option>)}
        </select>
      </label>
      <button disabled={pending} className="paint-graphite rounded-sm px-3 py-2 text-sm font-semibold text-ivory">{pending ? 'Saving…' : 'Save assignment'}</button>
    </div>
    {result.message && <p className="text-sm" role={result.ok ? 'status' : 'alert'}>{result.message}</p>}
  </form>;
}

export function LeadsInbox({ leads: rows, team }: { leads: Lead[]; team?: AgencyMember[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>(rows.some((l) => l.status === 'open') ? 'open' : 'all');
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const change = (id: string, status: string) => {
    start(async () => {
      try {
        const result = await setLeadStatus(id, status);
        setError(result.ok ? '' : 'Could not update this enquiry. Refresh to check your access.');
      } catch {
        setError('Could not update this enquiry. Refresh to check your access.');
      }
      router.refresh();
    });
  };
  const count = (f: string) => (f === 'all' ? rows.length : rows.filter((r) => r.status === f).length);
  const shown = filter === 'all' ? rows : rows.filter((r) => r.status === filter);

  if (!rows.length) {
    return (
      <div className="py-10 text-center">
        <p className="font-semibold text-graphite">No leads yet</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-stone">Callback and visit requests appear here after a buyer shares their contact.</p>
      </div>
    );
  }
  return (
    <div>
      {error && <p role="alert" className="mb-2 text-sm text-clay">{error}</p>}
      <div role="tablist" aria-label="Filter leads" className="flex flex-wrap gap-2 pb-4">
        {FILTERS.map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${filter === f ? 'paint-graphite border-graphite text-ivory' : 'border-line bg-white text-graphite hover:border-graphite'}`}>
            {f === 'all' ? 'All' : LEAD_LABEL[f]} <span className="opacity-70">({count(f)})</span>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="py-6 text-center text-sm text-stone">Nothing in this group.</p>}
      <ul className="space-y-3">
        {shown.map((l) => {
          const wa = waLink(l.buyerPhone, l.listingTitle);
          return (
            <li key={l.id} className={`rounded-md border p-4 ${l.status === 'open' ? 'border-clay bg-white' : 'border-line bg-white'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-graphite">{l.buyerName}</span>
                    {l.status === 'open' && <span className="rounded-sm bg-clay px-1.5 py-0.5 text-[11px] font-bold uppercase text-ivory">New</span>}
                    <span className="text-xs text-stone">{timeAgo(l.at)}</span>
                  </div>
                  <div className="mt-0.5 break-words text-sm text-stone">{l.visit?.type === 'callback' ? 'Requested a callback' : 'Sent an enquiry'} on <span className="text-graphite">{l.listingTitle}</span>{l.visitDate && !l.visit ? ` · preferred date ${l.visitDate}` : ''}</div>
                  {l.kind === 'enquiry' && l.message && <p className="mt-2 whitespace-pre-line rounded-sm bg-sand p-2.5 text-sm text-graphite">{l.message}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {l.buyerPhone && (
                    <a href={`tel:${l.buyerPhone}`} className="paint-graphite inline-flex items-center gap-1.5 rounded-sm px-3 py-2 text-xs font-bold text-ivory"><Phone className="h-3.5 w-3.5" aria-hidden />Call<span className="sr-only"> {l.buyerName}</span></a>
                  )}
                  {wa && (
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="paint-moss inline-flex items-center gap-1.5 rounded-sm px-3 py-2 text-xs font-bold text-ivory"><MessageCircle className="h-3.5 w-3.5" aria-hidden />WhatsApp<span className="sr-only"> {l.buyerName}</span></a>
                  )}
                  <label className="text-xs text-stone">
                    <span className="sr-only">Status for {l.buyerName}</span>
                    <select disabled={pending} value={l.status} onChange={(e) => change(l.id, e.target.value)} className="rounded-sm border border-line bg-white px-2 py-2 text-xs font-semibold text-graphite">
                      {Object.entries(LEAD_LABEL).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </label>
                </div>
              </div>
              {l.assignmentVersion !== undefined && <p className="mt-2 text-sm text-stone">Responsible: {l.assigneeId ? l.assigneeName ?? 'Team member' : 'Unassigned (owner queue)'}</p>}
              {l.visit && <VisitControls visit={l.visit} />}
              {team && l.assignmentVersion !== undefined && (l.status !== 'closed' || hasFutureVisit(l.visit)) && <Assignment lead={l} team={team} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
