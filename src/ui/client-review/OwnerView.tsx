import { Button, toast } from "./controls";
import { useState } from "react";

import { ENQUIRY_WEEKS, OWNER_LISTINGS, STALE_AFTER_DAYS, matchesQuery } from "./review-data";

import { Block, Empty, Metrics, PageHead, Status, Thumb, Trend, keyAction, type ViewProps } from "./ui";

export function OwnerView({ query, resetQuery }: ViewProps) {
  const [list, setList] = useState(OWNER_LISTINGS);
  const patch = (id: string, change: Partial<(typeof OWNER_LISTINGS)[number]>) => setList((l) => l.map((p) => (p.id === id ? { ...p, ...change } : p)));
  const stale = list.filter((p) => p.confirmedDaysAgo > STALE_AFTER_DAYS);
  const corrections = list.filter((p) => p.correction);
  const rows = list.filter((p) => matchesQuery(query, p.name, p.place)).sort((a, b) => b.confirmedDaysAgo - a.confirmedDaysAgo);

  return (
    <>
      <PageHead eyebrow="Al Noor Holdings · Owner" title="Your listings" />
      <Metrics
        items={[
          { label: "Listings", value: list.length },
          { label: "Need confirming", value: stale.length, note: `Older than ${STALE_AFTER_DAYS} days` },
          { label: "Open corrections", value: corrections.length },
          { label: "Enquiries this week", value: list.reduce((n, p) => n + p.enquiries, 0) },
        ]}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Block id="inventory" title="Availability, oldest first">
          {rows.length === 0 ? (
            <Empty action="Clear search" onAction={resetQuery}>
              No listing matches.
            </Empty>
          ) : (
            <ul>
              {rows.map((p) => {
                const old = p.confirmedDaysAgo > STALE_AFTER_DAYS;
                return (
                  <li key={p.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-line py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                    <Thumb src={p.image} />
                    <div className="min-w-0">
                      <h3 className="truncate font-medium">{p.name}</h3>
                      <p className="truncate text-sm text-muted-foreground">
                        {p.place} · <span className="num">{p.terms}</span>
                      </p>
                      <p className="mt-1">
                        <Status tone={old ? "warn" : "ok"}>
                          {p.confirmedDaysAgo === 0 ? "Availability confirmed today" : `Availability confirmed ${p.confirmedDaysAgo} days ago`}
                        </Status>
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      {p.confirmedDaysAgo === 0 ? (
                        <span className="text-sm text-muted-foreground">Up to date</span>
                      ) : (
                        <Button
                          size="sm"
                          variant={old ? "default" : "outline"}
                          className={old ? keyAction : undefined}
                          aria-label={`Confirm availability of ${p.name}`}
                          onClick={() => {
                            patch(p.id, { confirmedDaysAgo: 0 });
                            toast(`${p.name} confirmed as available`);
                          }}
                        >
                          Confirm availability
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Block>
        <div className="grid content-start gap-10">
          <Block id="corrections" title="Corrections requested">
            {corrections.length === 0 ? (
              <Empty>Nothing to correct.</Empty>
            ) : (
              <ul>
                {corrections.map((p) => (
                  <li key={p.id} className="border-b border-line py-3 text-sm">
                    <p className="font-medium">{p.correction}</p>
                    <p className="text-muted-foreground">{p.name}</p>
                    <Button variant="link" size="sm" className="mt-1 h-auto p-0" aria-label={`Mark corrected: ${p.name}`} onClick={() => patch(p.id, { correction: null })}>
                      Mark as corrected
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Block>
          <Block id="enquiries" title="Enquiries, last 8 weeks">
            <div className="pt-4">
              <Trend points={ENQUIRY_WEEKS} label={`Weekly enquiries rose from ${ENQUIRY_WEEKS[0]} to ${ENQUIRY_WEEKS.at(-1)} over 8 weeks`} />
              <p className="num mt-1 flex justify-between text-xs text-muted-foreground">
                <span>{ENQUIRY_WEEKS[0]} / week</span>
                <span>{ENQUIRY_WEEKS.at(-1)} / week</span>
              </p>
            </div>
          </Block>
        </div>
      </div>
    </>
  );
}
