'use client';

import { useActionState } from "react";
import { factLabels, factMeasurement, type FactReviewWorkspace } from "@/lib/verification";
import { formatIndiaTime } from "@/lib/marketplace";
import { T } from "@/ui/content";
import { decideListingFact, updateAvailabilityPolicy } from "./actions";

export function FactReviewForm({ listing, review }: { listing: string; review: FactReviewWorkspace }) {
  const [result, submit, pending] = useActionState(decideListingFact, "");
  return <section aria-labelledby="specific-fact-review" className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
    <h3 id="specific-fact-review" className="font-semibold text-slate-900"><T k="fact-review.title">Review the reported area</T></h3>
    <p className="text-sm">{factLabels[review.fact.kind]} · {factMeasurement(review.fact)}</p>
    <p className="text-xs text-slate-600"><T k="fact-review.instruction">Use a document that states this measurement in the same unit and basis.</T></p>
    <form action={submit} className="space-y-3">
      <input name="listing" type="hidden" value={listing} />
      <input name="revision" type="hidden" value={review.revision} />
      <input name="previous" type="hidden" value={review.history[0]?.id ?? ""} />
      <fieldset disabled={pending} className="space-y-3">
        <label className="block text-sm"><T k="fact-review.evidence">Supporting document</T>
          <select className="mt-1 block w-full rounded-sm border border-slate-300 p-2" name="document" defaultValue="">
            <option value="">Select a document</option>
            {review.documents.map((doc, index) => <option key={doc.id} value={JSON.stringify({ id: doc.id, version: doc.version })}>
              {doc.kind} ({index + 1})
            </option>)}
          </select>
        </label>
        <ul className="space-y-1 text-sm">
          {review.documents.map((doc, index) => <li key={doc.id}>
            <a href={`/admin/verification/documents/${doc.id}`} target="_blank" rel="noopener noreferrer" className="underline">
              <T k="fact-review.open-document">Open private document</T>{' '}{doc.kind} ({index + 1})
            </a>
          </li>)}
        </ul>
        <label className="block text-sm"><T k="fact-review.expiry">Evidence expiry in India time, if known</T>
          <input name="expiry" type="date" className="mt-1 block rounded-sm border border-slate-300 p-2" />
        </label>
        <label className="block text-sm"><T k="fact-review.private-reason">Private reason, required for clarification or withdrawal</T>
          <textarea name="reason" maxLength={500} className="mt-1 block w-full rounded-sm border border-slate-300 p-2" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button name="outcome" value="matched" disabled={!review.documents.length} className="rounded-sm bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">
            <T k="fact-review.match">Record area match</T>
          </button>
          <button name="outcome" value="clarify" disabled={!review.documents.length} className="rounded-sm border border-slate-300 px-3 py-2 text-sm disabled:opacity-50">
            <T k="fact-review.clarify">Request clarification</T>
          </button>
          <button name="outcome" value="withdrawn" disabled={!review.history.length} className="rounded-sm border border-slate-300 px-3 py-2 text-sm disabled:opacity-50">
            <T k="fact-review.withdraw">Withdraw prior review</T>
          </button>
        </div>
      </fieldset>
    </form>
    {result && <p role={result === "Fact review saved." ? "status" : "alert"} className="text-sm">{result}</p>}
    {review.history.length > 0 && <ul className="space-y-1 border-t border-slate-200 pt-2 text-sm" aria-label="Fact review history">
      {review.history.map((entry) => <li key={entry.id}>
        {entry.decision} · {factMeasurement(entry.fact)} · {entry.document_kind} · {formatIndiaTime(entry.reviewed_at)} IST
        {entry.reason && ` · ${entry.reason}`}
      </li>)}
    </ul>}
  </section>;
}

export function AvailabilityPolicyForm({ days }: { days: number }) {
  const [result, submit, pending] = useActionState(updateAvailabilityPolicy, "");
  return <form action={submit} className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
    <label className="block text-sm font-semibold"><T k="availability.freshness-period">Recent confirmation period in elapsed days</T>
      <input name="days" type="number" min={1} max={30} defaultValue={days} required className="ml-2 w-20 rounded-sm border border-slate-300 p-2" />
    </label>
    <button disabled={pending} className="rounded-sm bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
      <T k="availability.save-period">Save confirmation period</T>
    </button>
    {result && <p role="status" className="text-sm">{result}</p>}
  </form>;
}
