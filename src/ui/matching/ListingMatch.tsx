"use client";

import { useCallback, useRef, useState } from "react";
import { readMatchChoices, readPropertyMatches } from "@/app/(site)/match/actions";
import { useHydrated } from "@/lib/use-hydrated";
import { useRefreshAt } from "@/lib/use-refresh-at";
import type { MatchOffer } from "@/lib/matching";
import { T } from "@/ui/content";
import { MatchReasons } from "./MatchReasons";
import { matchButton } from "./MatchBuilder";

export function ListingMatch({ listing }: { listing: string }) {
  const hydrated = useHydrated();
  const [choices, setChoices] = useState<{ id: string; name: string }[]>();
  const [selected, setSelected] = useState("");
  const [offer, setOffer] = useState<MatchOffer>();
  const [deadline, setDeadline] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const serial = useRef(0);

  const load = useCallback(async (id: string) => {
    const read = ++serial.current;
    setOffer(undefined);
    setMessage("");
    if (!id) return;
    setBusy(true);
    try {
      const result = await readPropertyMatches({ requirement: id, selected: [listing] });
      if (read !== serial.current) return;
      const row = result && "listings" in result ? result.listings[0] : undefined;
      setDeadline(result && "nextCheckAt" in result ? result.nextCheckAt : null);
      setOffer(row);
      if (!row) setMessage("This listing is outside the selected locations or transaction, or its availability has changed.");
    } catch {
      if (read === serial.current) setMessage("Could not check this listing against your requirement.");
    } finally {
      if (read === serial.current) setBusy(false);
    }
  }, [listing]);
  const refresh = useCallback(() => { if (selected) void load(selected); }, [load, selected]);
  useRefreshAt(deadline, refresh, Boolean(offer));

  return <section className="space-y-2 rounded-md border border-line bg-white p-4" aria-label="Check a saved requirement" data-no-track>
    <h3 className="font-semibold"><T k="match.listing-title">Check a saved requirement</T></h3>
    {!choices ? <button type="button" className={matchButton} disabled={!hydrated || busy} onClick={async () => {
      setBusy(true);
      try { setChoices(await readMatchChoices()); }
      catch { setMessage("Could not load your saved requirements."); }
      finally { setBusy(false); }
    }}><T k="match.load-private">Show my requirements</T></button> : choices.length ?
      <label className="block text-sm"><T k="match.choose-private">Choose a requirement</T>
        <select className="ml-2 max-w-full rounded border border-line p-2" value={selected} onChange={(event) => {
          setSelected(event.target.value); void load(event.target.value);
        }}><option value="">Choose</option>{choices.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
      </label> : <p className="text-sm"><T k="match.no-private">Save an active requirement to compare it here.</T></p>}
    {busy && <p role="status"><T k="match.loading">Checking current offers…</T></p>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {offer && <MatchReasons offers={[offer]} />}
  </section>;
}
