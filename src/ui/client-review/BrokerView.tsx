import { Button } from "./controls";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";

import { formatAed } from "./demo-data";
import { LEADS, STAGES, matchesQuery } from "./review-data";

import { Block, Empty, Metrics, PageHead, type ViewProps } from "./ui";

const WON = STAGES.length - 1;

export function BrokerView({ query, resetQuery }: ViewProps) {
  const [leads, setLeads] = useState(LEADS);
  const [moved, setMoved] = useState<{ id: string; text: string } | null>(null);
  // The moved row is re-created under its new stage; hand focus back to it.
  useEffect(() => {
    if (moved) document.getElementById(`lead-${moved.id}`)?.focus();
  }, [moved]);

  const move = (id: string, by: number) => {
    const lead = leads.find((l) => l.id === id);
    if (!lead) return;
    const stage = Math.min(WON, Math.max(0, lead.stage + by));
    setLeads((list) => list.map((l) => (l.id === id ? { ...l, stage } : l)));
    setMoved({ id, text: `${lead.name} moved to ${STAGES[stage]}.` });
  };
  const open = leads.filter((l) => l.stage < WON);
  const next = [...open].sort((a, b) => a.dueHours - b.dueHours).slice(0, 4);
  const shown = leads.filter((l) => matchesQuery(query, l.name, l.company, l.need, l.property));

  return (
    <>
      <PageHead eyebrow="Layla Haddad · Meridian Industrial" title="Pipeline" />
      <Metrics
        items={[
          { label: "Active leads", value: open.length },
          { label: "Open value", value: `AED ${(open.reduce((n, l) => n + l.value, 0) / 1_000_000).toFixed(1)}M`, note: "Yearly rent or asking price" },
          { label: "Visits booked", value: leads.filter((l) => l.stage === 2).length },
          { label: "Won", value: leads.filter((l) => l.stage === WON).length },
        ]}
      />
      <p aria-live="polite" className="sr-only">
        {moved?.text}
      </p>
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Block id="pipeline" title="Leads by stage">
          {shown.length === 0 ? (
            <Empty action="Clear search" onAction={resetQuery}>
              No lead matches.
            </Empty>
          ) : (
            STAGES.map((stage, s) => {
              const group = shown.filter((l) => l.stage === s);
              return (
                <div key={stage} role="group" aria-label={`${stage}, ${group.length} leads`}>
                  <h3 className="eyebrow flex justify-between bg-muted px-3 py-2 text-muted-foreground">
                    <span>
                      {stage} <span className="num ml-1">{group.length}</span>
                    </span>
                    <span className="num">{formatAed(group.reduce((n, l) => n + l.value, 0))}</span>
                  </h3>
                  {group.length === 0 ? <p className="border-b border-line px-3 py-3 text-sm text-muted-foreground">No leads at this stage.</p> : null}
                  <ul>
                    {group.map((l) => (
                      <li key={l.id} id={`lead-${l.id}`} tabIndex={-1} className="grid gap-x-4 gap-y-2 border-b border-line px-3 py-3 text-sm -outline-offset-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{l.name}</p>
                          <p className="truncate text-muted-foreground">
                            {l.company} · {l.need}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate">{l.property}</p>
                          <p className="num text-xs text-muted-foreground">
                            {formatAed(l.value)} · next {l.due}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="ghost" size="sm" disabled={s === 0} aria-label={s === 0 ? `${l.name} is at the first stage` : `Move ${l.name} back to ${STAGES[s - 1]}`} onClick={() => move(l.id, -1)}>
                            <ArrowLeft className="size-3.5" aria-hidden />
                          </Button>
                          <Button variant="outline" size="sm" disabled={s === WON} aria-label={s === WON ? `${l.name} is won` : `Move ${l.name} to ${STAGES[s + 1]}`} onClick={() => move(l.id, 1)}>
                            {s === WON ? "Won" : STAGES[s + 1]}
                            <ArrowRight className="size-3.5" aria-hidden />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </Block>
        <Block id="follow-up" title="Next follow-ups">
          {next.length === 0 ? (
            <Empty>No follow-ups left.</Empty>
          ) : (
            <ol>
              {next.map((l, n) => (
                <li key={l.id} className="border-b border-line py-3 text-sm">
                  <p className={`num text-xs ${n === 0 ? "text-signal" : "text-muted-foreground"}`}>{l.due}</p>
                  <p className="mt-0.5 font-medium">{l.task}</p>
                  <p className="text-muted-foreground">
                    {l.name} · {STAGES[l.stage]}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Block>
      </div>
    </>
  );
}
