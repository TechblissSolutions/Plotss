'use client';

import { useActionState } from 'react';
import { changeVisit } from '@/app/(app)/visit-actions';
import { formatIndiaTime, indiaVisitInput, visitLabels, type VisitDetails } from '@/lib/marketplace';
import { T } from '@/ui/content';

const button = 'rounded-sm border border-line px-3 py-2 text-xs font-semibold disabled:opacity-60';
const field = 'block w-full rounded-sm border border-line p-2 text-xs';

export function VisitTiming({ visit }: { visit: VisitDetails }) {
  if (!visit.state) return null;
  return <div className="space-y-1 text-sm">
    <p className="font-semibold">{visitLabels[visit.state]}</p>
    {visit.start && visit.end ? <p>{formatIndiaTime(visit.start, visit.end)} IST</p> :
      visit.legacyDate && <p>{visit.legacyDate}</p>}
    {!visit.available && <p className="text-clay">{visit.availability}</p>}
  </div>;
}

export function VisitControls({ visit, buyer = false }: { visit: VisitDetails; buyer?: boolean }) {
  const [result, submit, pending] = useActionState(changeVisit, { ok: false, message: '' });
  const awaiting = visit.state === 'requested' || visit.state === 'reconfirmation';
  const open = !visit.elapsed && (awaiting || visit.state === 'confirmed');
  const start = visit.start ? indiaVisitInput(visit.start) : null;
  const end = visit.end ? indiaVisitInput(visit.end) : null;
  if (!visit.state) return null;
  return <div className="mt-3 space-y-3">
    <VisitTiming visit={visit} />
    {visit.type === 'visit' && open && <form action={submit} className="space-y-2">
      <input type="hidden" name="lead" value={visit.id} />
      <input type="hidden" name="version" value={visit.version} />
      {!buyer && <input type="hidden" name="assignment" value={visit.assignmentVersion} />}
      <fieldset disabled={pending} className="flex flex-wrap items-end gap-2">
        {buyer && visit.available && start && end && <div key={visit.version} className="grid min-w-0 w-full gap-2 sm:grid-cols-3">
          <label className="text-xs"><T k="visit.change-date">New date</T><input name="date" type="date" defaultValue={start.date} className={field} /></label>
          <label className="text-xs"><T k="visit.change-start">New start (IST)</T><input name="start" type="time" defaultValue={start.time} className={field} /></label>
          <label className="text-xs"><T k="visit.change-end">New end (IST)</T><input name="end" type="time" defaultValue={end.time} className={field} /></label>
        </div>}
        {buyer && visit.available && <button name="operation" value="revise" className={button}><T k="visit.revise">Request a new time</T></button>}
        {!buyer && awaiting && visit.available && <button name="operation" value="confirm" className={`${button} paint-graphite text-ivory`}><T k="visit.confirm-exact">Confirm requested time</T></button>}
        {!buyer && awaiting && <label className="text-xs"><T k="visit.reason">Reason for decline or cancellation</T>
          <select name="reason" className={field} defaultValue="slot_unavailable">
            <option value="slot_unavailable">Time unavailable</option>
            <option value="listing_unavailable">Listing unavailable</option>
            <option value="other">Cannot accommodate</option>
          </select>
        </label>}
        {!buyer && awaiting && <button name="operation" value="decline" className={button}><T k="visit.decline">Decline request</T></button>}
        <button name="operation" value="cancel" className={`${button} text-clay`}><T k="visit.cancel">Cancel visit</T></button>
      </fieldset>
      {buyer && visit.state === 'confirmed' && <p className="text-xs text-stone"><T k="visit.release">Requesting a new time releases the previous confirmation.</T></p>}
    </form>}
    {pending && <p role="status" className="text-xs"><T k="visit.saving">Saving appointment…</T></p>}
    {result.message && <p role={result.ok ? 'status' : 'alert'} className="text-sm">{result.message}</p>}
  </div>;
}
