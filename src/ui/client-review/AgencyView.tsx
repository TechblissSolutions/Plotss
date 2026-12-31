import { useState } from "react";

import { AGENCY_LEADS, TEAM, matchesQuery } from "./review-data";

import { Block, Empty, FilterTabs, Metrics, PageHead, type ViewProps } from "./ui";

export function AgencyView({ query, resetQuery }: ViewProps) {
  const [leads, setLeads] = useState(AGENCY_LEADS);
  const [show, setShow] = useState<"unassigned" | "assigned" | "all">("unassigned");
  const load = (id: string) => leads.filter((l) => l.assignee === id).length;
  const unassigned = leads.filter((l) => !l.assignee).length;
  const free = TEAM.reduce((n, m) => n + Math.max(0, m.capacity - load(m.id)), 0);
  const busiest = [...TEAM].sort((a, b) => load(b.id) - load(a.id))[0];
  const rows = leads.filter((l) => (show === "all" || (show === "unassigned") === !l.assignee) && matchesQuery(query, l.name, l.need));

  return (
    <>
      <PageHead eyebrow="Meridian Industrial · Agency" title="Team workload" />
      <Metrics
        items={[
          { label: "Unassigned leads", value: unassigned },
          { label: "Assigned", value: leads.length - unassigned },
          { label: "Free capacity", value: free, note: "Leads the team can still take" },
          { label: "Busiest", value: <span className="font-sans text-lg">{busiest ? `${busiest.name.split(" ")[0]}, ${load(busiest.id)}` : "None"}</span> },
        ]}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Block
          id="leads"
          title="Leads"
          aside={
            <FilterTabs
              label="Show leads"
              value={show}
              onChange={setShow}
              options={[
                { id: "unassigned", label: "Unassigned", count: unassigned },
                { id: "assigned", label: "Assigned", count: leads.length - unassigned },
                { id: "all", label: "All", count: leads.length },
              ]}
            />
          }
        >
          {rows.length === 0 ? (
            <Empty action={query ? "Clear search" : "Show all"} onAction={query ? resetQuery : () => setShow("all")}>
              {show === "unassigned" && !query ? "Every lead has an owner." : "No lead in this view."}
            </Empty>
          ) : (
            <ul>
              {rows.map((l) => (
                <li key={l.id} className="grid gap-x-4 gap-y-2 border-b border-line py-3 text-sm sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{l.name}</p>
                    <p className="truncate text-muted-foreground">
                      {l.need} · <span className="num text-xs">{l.received}</span>
                    </p>
                  </div>
                  <select aria-label={`Assign ${l.name}`} className="h-9" value={l.assignee ?? "none"} onChange={(event) => {const v=event.currentTarget.value;setLeads((list) => list.map((x) => (x.id === l.id ? { ...x, assignee: v === "none" ? null : v } : x)))}}>
                      <option value="none">Unassigned</option>
                      {TEAM.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                </li>
              ))}
            </ul>
          )}
        </Block>
        <Block id="team" title="Brokers">
          <ul>
            {TEAM.map((m) => {
              const n = load(m.id);
              return (
                <li key={m.id} className="border-b border-line py-3 text-sm">
                  <p className="flex justify-between gap-3">
                    <span className="font-medium">{m.name}</span>
                    <span className="num" aria-label={`${n} of ${m.capacity} leads`}>
                      {n} / {m.capacity}
                    </span>
                  </p>
                  <div className="mt-2 h-1 bg-secondary" aria-hidden>
                    <div className={n > m.capacity ? "h-full bg-signal" : "h-full bg-blue"} style={{ width: `${Math.min(100, (n / m.capacity) * 100)}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{n > m.capacity ? "Over capacity" : n === m.capacity ? "At capacity" : `Room for ${m.capacity - n}`}</p>
                </li>
              );
            })}
          </ul>
        </Block>
      </div>
    </>
  );
}
