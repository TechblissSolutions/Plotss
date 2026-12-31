import { Button, Label, Textarea, Sheet, SheetContent, SheetTitle, SheetHeader, SheetDescription, toast } from "./controls";
import { useState } from "react";

import { ACTIVITY, QUEUE, SCHEDULED, SERVICES, ageLabel, canApprove, matchesQuery, type QueueItem, type QueueStatus } from "./review-data";

import { Block, Empty, FilterTabs, Metrics, PageHead, Status, keyAction, type ViewProps } from "./ui";

const TITLES: Record<string, string> = { operations: "Review queue", inventory: "Inventory reviews", people: "People and agency reviews", trust: "Trust and evidence reviews", studio: "Studio reviews", revenue: "Revenue reviews" };
const STATUS = { open: { tone: "key", text: "Awaiting review" }, correction: { tone: "warn", text: "Correction requested" }, approved: { tone: "ok", text: "Approved" } } as const;
const COLS = "lg:grid lg:grid-cols-[4.5rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_4rem_6.5rem_10.5rem] lg:items-center lg:gap-4";
const SORTS: Record<string, (a: QueueItem, b: QueueItem) => number> = {
  oldest: (a, b) => b.ageHours - a.ageHours,
  newest: (a, b) => a.ageHours - b.ageHours,
  property: (a, b) => a.subject.localeCompare(b.subject),
  agency: (a, b) => a.agency.localeCompare(b.agency),
};

export function AdminView({ query, section, resetQuery }: ViewProps) {
  const [items, setItems] = useState(QUEUE);
  const [activity, setActivity] = useState(ACTIVITY);
  const [tab, setTab] = useState<"all" | QueueStatus>("open");
  const [sort, setSort] = useState("oldest");
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const scoped = items.filter((i) => section === "operations" || i.area === section);
  const count = (s: QueueStatus) => scoped.filter((i) => i.status === s).length;
  const oldest = Math.max(0, ...scoped.filter((i) => i.status === "open").map((i) => i.ageHours));
  const rows = scoped
    .filter((i) => (tab === "all" || i.status === tab) && matchesQuery(query, i.id, i.subject, i.detail, i.agency, i.issue, i.owner))
    .sort(SORTS[sort] ?? SORTS["oldest"]);
  const current = items.find((i) => i.id === openId);
  const missing = current?.facts.filter((f) => f.value === null).length ?? 0;

  const close = () => {
    setOpenId(null);
    setReason("");
  };
  const decide = (item: QueueItem, status: QueueStatus, text: string) => {
    setItems((list) => list.map((i) => (i.id === item.id ? { ...i, status } : i)));
    setActivity((a) => [{ when: "Just now", text }, ...a]);
    toast(status === "approved" ? `${item.id} approved` : `Correction requested on ${item.id}`);
    close();
  };

  return (
    <>
      <PageHead eyebrow="Operations · Dubai" title={TITLES[section] ?? "Review queue"} />
      <Metrics
        items={[
          { label: "Awaiting review", value: count("open") },
          { label: "Correction requested", value: count("correction") },
          { label: "Approved", value: count("approved") },
          { label: "Oldest waiting", value: oldest ? ageLabel(oldest) : "None" },
        ]}
      />
      <div className="mt-8 grid gap-10 min-[1440px]:grid-cols-[minmax(0,1fr)_17rem]">
        <Block
          id="queue"
          title="Queue"
          aside={
            <select aria-label="Sort queue" className="h-8 w-40" value={sort} onChange={e=>setSort(e.currentTarget.value)}>
                <option value="oldest">Oldest first</option>
                <option value="newest">Newest first</option>
                <option value="property">Subject A to Z</option>
                <option value="agency">Agency A to Z</option>
              </select>
          }
        >
          <div className="mt-3">
            <FilterTabs
              label="Filter by status"
              value={tab}
              onChange={setTab}
              options={[
                { id: "open", label: "Awaiting review", count: count("open") },
                { id: "correction", label: "Correction requested", count: count("correction") },
                { id: "approved", label: "Approved", count: count("approved") },
                { id: "all", label: "All", count: scoped.length },
              ]}
            />
          </div>
          <div className={`eyebrow mt-4 hidden border-b border-line pb-2 text-muted-foreground ${COLS}`} aria-hidden>
            <span>ID</span>
            <span>Subject</span>
            <span>Agency</span>
            <span>Issue</span>
            <span>Age</span>
            <span>Owner</span>
            <span>Status</span>
          </div>
          {rows.length === 0 ? (
            <Empty action={query ? "Clear search" : tab !== "all" ? "Show all" : undefined} onAction={query ? resetQuery : () => setTab("all")}>
              Nothing in this view.
            </Empty>
          ) : (
            <ul>
              {rows.map((i) => (
                <li key={i.id} className="border-b border-line">
                  <button
                    type="button"
                    onClick={() => setOpenId(i.id)}
                    aria-label={`Open evidence for ${i.id}, ${i.subject}`}
                    className={`flex w-full cursor-pointer flex-col gap-1 py-3 text-left text-sm transition-colors -outline-offset-2 hover:bg-muted ${COLS}`}
                  >
                    <span className="num text-xs text-muted-foreground">{i.id}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{i.subject}</span>
                      <span className="block truncate text-xs text-muted-foreground">{i.detail}</span>
                    </span>
                    <span className="truncate text-muted-foreground">{i.agency}</span>
                    <span className="min-w-0 lg:truncate">{i.issue}</span>
                    <span className="flex items-center justify-between gap-4 lg:contents">
                      <span className="num text-xs">{ageLabel(i.ageHours)}</span>
                      <span className="truncate text-muted-foreground">{i.owner}</span>
                      <Status tone={STATUS[i.status].tone}>{STATUS[i.status].text}</Status>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <aside className="grid content-start gap-8 sm:grid-cols-3 min-[1440px]:grid-cols-1" aria-label="Operations status">
          <div>
            <h2 className="eyebrow border-b border-line pb-2 text-muted-foreground">Activity</h2>
            <ol aria-live="polite">
              {activity.slice(0, 5).map((a, n) => (
                <li key={`${a.text}${n}`} className="border-b border-line py-2.5 text-sm">
                  <span className="num block text-xs text-muted-foreground">{a.when}</span>
                  {a.text}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="eyebrow border-b border-line pb-2 text-muted-foreground">Service health</h2>
            <ul>
              {SERVICES.map((s) => (
                <li key={s.name} className="border-b border-line py-2.5 text-sm">
                  {s.name}
                  <span className="block text-xs text-muted-foreground">
                    <Status tone={s.ok ? "ok" : "warn"}>
                      <span className="text-xs">{s.state}</span>
                    </Status>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="eyebrow border-b border-line pb-2 text-muted-foreground">Scheduled work</h2>
            <ul>
              {SCHEDULED.map((s) => (
                <li key={s.text} className="border-b border-line py-2.5 text-sm">
                  <span className="num block text-xs text-muted-foreground">{s.when}</span>
                  {s.text}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <Sheet open={!!current} onOpenChange={(o) => !o && close()}>
        <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md">
          {current ? (
            <>
              <SheetHeader className="border-b border-line p-6 text-left">
                <p className="num text-xs text-muted-foreground">
                  {current.id} · {current.agency} · {ageLabel(current.ageHours)} old
                </p>
                <SheetTitle className="display-3 font-normal">{current.subject}</SheetTitle>
                <SheetDescription>{current.issue}</SheetDescription>
              </SheetHeader>
              {current.image ? <img src={current.image} alt="" className="aspect-[16/7] w-full object-cover" /> : null}
              <div className="p-6">
                <h3 className="eyebrow text-muted-foreground">
                  Evidence · {current.facts.length - missing} reviewed, {missing} missing
                </h3>
                <dl className="mt-2">
                  {current.facts.map((f) => (
                    <div key={f.label} className="flex justify-between gap-4 border-b border-line py-2.5 text-sm">
                      <dt className="text-muted-foreground">{f.label}</dt>
                      <dd className={f.value === null ? "font-medium text-destructive" : "text-right"}>{f.value ?? "Missing"}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-5">
                  <Status tone={STATUS[current.status].tone}>{STATUS[current.status].text}</Status>
                </p>
                {current.status === "open" ? (
                  <form
                    className="mt-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (reason.trim()) decide(current, "correction", `You requested a correction on ${current.id}: ${reason.trim()}`);
                    }}
                  >
                    <Label htmlFor="reason">Reason for correction</Label>
                    <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What should the agency supply or fix?" className="mt-2" />
                    <div className="mt-4 flex flex-wrap gap-3">
                      <Button type="submit" variant="outline" disabled={!reason.trim()}>
                        Request correction
                      </Button>
                      <Button type="button" className={keyAction} disabled={!canApprove(current)} onClick={() => decide(current, "approved", `You approved ${current.id}: ${current.subject}.`)}>
                        Approve
                      </Button>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {canApprove(current) ? "Every fact is supplied, so this item can be approved." : "Approval is off while a fact is missing. Request a correction instead."} Demo only: nothing is sent.
                    </p>
                  </form>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    {current.status === "approved" ? "Approved in this demo session." : `Waiting for ${current.agency} to respond.`}
                  </p>
                )}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
