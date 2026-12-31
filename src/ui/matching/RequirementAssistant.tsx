"use client";

import { useState, type FormEvent } from "react";
import type { RequirementProposal } from "@/lib/ai/local-assistance";
import { proposeRequirementChanges } from "@/lib/ai/requirement-diff";
import type { MatchLocation, MatchSpec } from "@/lib/matching";
import { matchButton } from "./MatchBuilder";

export function RequirementAssistant({ spec, locations, apply, disabled }: {
  spec: MatchSpec; locations: MatchLocation[]; apply: (value: MatchSpec) => void; disabled: boolean;
}) {
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<RequirementProposal>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const diff = proposal && proposeRequirementChanges(spec, proposal, locations);

  async function suggest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFailed(false);
    setProposal(undefined);
    try {
      const response = await fetch("/api/match/assistance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      if (!response.ok) throw new Error("Suggestion unavailable");
      setProposal((await response.json()).proposal);
      setText("");
    } catch { setFailed(true); }
    finally { setPending(false); }
  }

  return <details className="rounded-md border border-line bg-white p-3 sm:p-4">
    <summary className="cursor-pointer font-semibold">Suggest requirement fields</summary>
    <form className="mt-3 space-y-2" onSubmit={suggest}>
      <label className="market-label">Describe the property you need
        <textarea maxLength={300} required disabled={pending} rows={3} className="market-field" value={text} onChange={(event) => {
          setText(event.target.value);
          setProposal(undefined);
        }} />
      </label>
      <button className={matchButton} disabled={disabled || pending || !text.trim()}>Review suggestions</button>
    </form>
    {pending && <p role="status" className="mt-2 text-sm">Reading your description.</p>}
    {failed && <p role="alert" className="mt-2 text-sm">Suggestions are unavailable. You can still edit the requirement directly.</p>}
    {diff && <div className="mt-3 space-y-2 text-sm">
      {diff.changes.length ? <ul className="space-y-1" aria-label="Proposed field changes">
        {diff.changes.map(change => <li key={change.label}><strong>{change.label}</strong> {change.before} → {change.after}</li>)}
      </ul> : <p role="status">No field changes to apply.</p>}
      {diff.cautions.length > 0 && <ul className="space-y-1 text-stone" aria-label="Details to confirm">{diff.cautions.map(caution => <li key={caution}>{caution}</li>)}</ul>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled || !diff.changes.length} className={matchButton} onClick={() => {
          apply(diff.next);
          setProposal(undefined);
        }}>Apply to editor</button>
        <button type="button" className={matchButton} onClick={() => setProposal(undefined)}>Discard suggestions</button>
      </div>
    </div>}
  </details>;
}
