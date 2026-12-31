import { Button, Sheet, SheetContent, SheetTitle, SheetHeader, SheetDescription } from "./controls";
import { useState } from "react";

import { formatAed, formatArea } from "./demo-data";
import { DEVELOPMENTS, UNIT_STATUS, matchesQuery, type UnitStatus } from "./review-data";

import { Block, Empty, FilterTabs, Metrics, PageHead, Status, keyAction, type ViewProps } from "./ui";

const TONE = { available: "ok", reserved: "warn", leased: "idle" } as const;
const BAR = { available: "bg-verified", reserved: "bg-caution", leased: "bg-steel" } as const;
const ORDER: UnitStatus[] = ["available", "reserved", "leased"];

export function DeveloperView({ query, resetQuery }: ViewProps) {
  const [devId, setDevId] = useState(DEVELOPMENTS[0]?.id ?? "");
  const [holds, setHolds] = useState<Record<string, UnitStatus>>({});
  const [filter, setFilter] = useState<"all" | UnitStatus>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const dev = DEVELOPMENTS.find((d) => d.id === devId) ?? DEVELOPMENTS[0];
  if (!dev) return null;
  const all = dev.buildings.flatMap((b) => b.units.map((u) => ({ ...u, status: holds[u.id] ?? u.status, handover: b.handover })));
  const count = (s: UnitStatus, building?: string) => all.filter((u) => u.status === s && (!building || u.building === building)).length;
  const rows = all.filter((u) => (filter === "all" || u.status === filter) && matchesQuery(query, u.id, `Building ${u.building}`));
  const unit = all.find((u) => u.id === openId);

  return (
    <>
      <PageHead eyebrow={`Sahra Developments · ${dev.place}`} title={dev.name}>
        <FilterTabs
          label="Development"
          value={dev.id}
          onChange={(id) => {
            setDevId(id);
            setFilter("all");
          }}
          options={DEVELOPMENTS.map((d) => ({ id: d.id, label: d.name }))}
        />
      </PageHead>
      <Metrics
        items={[
          { label: "Units", value: all.length },
          { label: "Available", value: count("available") },
          { label: "On hold", value: count("reserved") },
          { label: "Leased", value: count("leased") },
        ]}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Block id="schedule" title="Availability by building">
          <img src={dev.image} alt="" className="mt-4 aspect-[16/9] w-full object-cover" />
          <ul>
            {dev.buildings.map((b) => (
              <li key={b.id} className="border-b border-line py-3 text-sm">
                <p className="flex justify-between gap-3">
                  <span className="font-medium">Building {b.id}</span>
                  <span className="num text-xs text-muted-foreground">{b.handover}</span>
                </p>
                <div className="mt-2 flex h-1.5 gap-px" aria-hidden>
                  {ORDER.map((s) => (count(s, b.id) ? <div key={s} className={BAR[s]} style={{ flexGrow: count(s, b.id) }} /> : null))}
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{ORDER.map((s) => `${count(s, b.id)} ${UNIT_STATUS[s].toLowerCase()}`).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </Block>
        <Block
          id="units"
          title="Units"
          aside={
            <FilterTabs
              label="Filter units by status"
              value={filter}
              onChange={setFilter}
              options={[{ id: "all", label: "All", count: all.length }, ...ORDER.map((s) => ({ id: s, label: UNIT_STATUS[s], count: count(s) }))]}
            />
          }
        >
          {rows.length === 0 ? (
            <Empty action={query ? "Clear search" : "Show all"} onAction={query ? resetQuery : () => setFilter("all")}>
              No unit in this view.
            </Empty>
          ) : (
            <ul>
              {rows.map((u) => (
                <li key={u.id} className="border-b border-line">
                  <button
                    type="button"
                    onClick={() => setOpenId(u.id)}
                    aria-label={`Open unit ${u.id}, ${UNIT_STATUS[u.status]}`}
                    className="grid w-full cursor-pointer grid-cols-2 items-center gap-x-4 gap-y-1 py-3 text-left text-sm transition-colors -outline-offset-2 hover:bg-muted sm:grid-cols-[6rem_minmax(0,1fr)_8rem_7rem]"
                  >
                    <span className="num font-medium">{u.id}</span>
                    <span className="num text-right text-muted-foreground sm:text-left">{formatArea(u.areaSqFt)}</span>
                    <span className="num text-xs text-muted-foreground">{u.handover}</span>
                    <span className="justify-self-end sm:justify-self-start">
                      <Status tone={TONE[u.status]}>{UNIT_STATUS[u.status]}</Status>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Block>
      </div>

      <Sheet open={!!unit} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-sm">
          {unit ? (
            <>
              <SheetHeader className="text-left">
                <p className="num text-xs text-muted-foreground">{dev.name}</p>
                <SheetTitle className="display-3 font-normal">Unit {unit.id}</SheetTitle>
                <SheetDescription>
                  Building {unit.building} · {unit.handover}
                </SheetDescription>
              </SheetHeader>
              <dl className="mt-4 text-sm">
                {[
                  ["Usable area", formatArea(unit.areaSqFt)],
                  ["Clear height", `${unit.clearHeightM} m`],
                  ["Loading docks", String(unit.docks)],
                  ["Rent", `AED ${unit.rentPerSqFt} per sq ft / year`],
                  ["Yearly rent", formatAed(unit.areaSqFt * unit.rentPerSqFt)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-line py-2.5">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="num text-right">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5">
                <Status tone={TONE[unit.status]}>{UNIT_STATUS[unit.status]}</Status>
              </p>
              {unit.status === "leased" ? (
                <p className="mt-3 text-sm text-muted-foreground">Leased units cannot be held.</p>
              ) : (
                <Button
                  className={`mt-4 ${unit.status === "available" ? keyAction : ""}`}
                  variant={unit.status === "available" ? "default" : "outline"}
                  onClick={() => setHolds((h) => ({ ...h, [unit.id]: unit.status === "available" ? "reserved" : "available" }))}
                >
                  {unit.status === "available" ? "Place on hold" : "Release hold"}
                </Button>
              )}
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
