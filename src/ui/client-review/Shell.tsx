"use client";
import { Button, Input, Sheet, SheetContent, SheetTitle, cn, Feedback } from "./controls";
import Link from "next/link";
import { ArrowLeft, Menu, Search } from "lucide-react";
import { useState, useEffect, useRef, type ComponentType } from "react";

import { ROLES, type Role } from "./review-data";

import { AdminView } from "./AdminView";
import { AgencyView } from "./AgencyView";
import { BrokerView } from "./BrokerView";
import { BuyerView } from "./BuyerView";
import { DeveloperView } from "./DeveloperView";
import { OwnerView } from "./OwnerView";
import { StudioView } from "./StudioView";
import type { ViewProps } from "./ui";

type Meta = { label: string; workspace: string; context: string; search: string; nav: [id: string, label: string][]; View: ComponentType<ViewProps> };
const META: Record<Role, Meta> = {
  admin: { label: "Super Admin", workspace: "Operations", context: "Dubai", search: "Search review queue", View: AdminView,
    nav: [["operations", "Operations"], ["inventory", "Inventory"], ["people", "People"], ["trust", "Trust"], ["studio", "Studio"], ["revenue", "Revenue"]] },
  buyer: { label: "Buyer", workspace: "Northline Trading", context: "Warehouse brief", search: "Search shortlist", View: BuyerView,
    nav: [["shortlist", "Shortlist"], ["brief", "Brief"], ["visit", "Next visit"]] },
  owner: { label: "Owner", workspace: "Al Noor Holdings", context: "Listings", search: "Search listings", View: OwnerView,
    nav: [["inventory", "Availability"], ["corrections", "Corrections"], ["enquiries", "Enquiries"]] },
  broker: { label: "Broker", workspace: "Layla Haddad", context: "Meridian Industrial", search: "Search leads", View: BrokerView,
    nav: [["pipeline", "Pipeline"], ["follow-up", "Follow-ups"]] },
  agency: { label: "Agency", workspace: "Meridian Industrial", context: "Team", search: "Search leads", View: AgencyView,
    nav: [["leads", "Leads"], ["team", "Brokers"]] },
  developer: { label: "Developer", workspace: "Sahra Developments", context: "Availability", search: "Search units", View: DeveloperView,
    nav: [["schedule", "Buildings"], ["units", "Units"]] },
  studio: { label: "Studio client", workspace: "Haddad Properties", context: "Plotss Studio", search: "Search projects", View: StudioView,
    nav: [["preview", "Preview"], ["milestones", "Milestones"], ["revisions", "Revisions"]] },
};

function SideNav({ meta, section, onSelect }: { meta: Meta; section: string; onSelect: (id: string) => void }) {
  return (
    <div className="flex h-full flex-col">
      <Link href="/" aria-label="Plotss home" className="block self-start px-5 pt-5">
        <span className="rv-brand">Plotss<span>.</span></span>
      </Link>
      <div className="mt-8 px-5">
        <p className="eyebrow text-muted-foreground">{meta.label}</p>
        <p className="mt-1.5 font-medium">{meta.workspace}</p>
        <p className="text-sm text-muted-foreground">{meta.context}</p>
      </div>
      <nav aria-label="Workspace" className="mt-8 flex-1">
        <ul>
          {meta.nav.map(([id, label]) => (
            <li key={id}>
              <button
                type="button"
                aria-current={section === id ? "true" : undefined}
                onClick={() => onSelect(id)}
                className={cn(
                  "relative block w-full cursor-pointer px-5 py-2 text-left text-sm transition-colors -outline-offset-2 hover:text-foreground",
                  section === id ? "bg-accent text-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-signal" : "text-muted-foreground",
                )}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-line px-5 py-4 text-xs text-muted-foreground">
        <p>Dubai demo · Changes reset when you leave.</p>
        <Link href="/review/warehouse" className="block my-3 text-foreground">3D warehouse ↗</Link>
        <Link href="/" className="mt-3 inline-flex items-center gap-1.5 text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden /> Plotss homepage
        </Link>
      </div>
    </div>
  );
}

function Workspace({ role }: { role: Role }) {
  const meta = META[role];
  const roleNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = roleNav.current;
    const tab = nav?.querySelector<HTMLElement>("a[aria-current=page]");
    if (nav && tab && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, tab.offsetLeft - nav.clientWidth / 2);
  }, [role]);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState(meta.nav[0]?.[0] ?? "");
  const [drawer, setDrawer] = useState(false);

  const select = (id: string) => {
    setSection(id);
    setDrawer(false);
    // Super Admin sections filter the queue; the others jump to a region of the page.
    if (role !== "admin")
      setTimeout(() => {
        const el = document.getElementById(id);
        el?.scrollIntoView();
        el?.focus({ preventScroll: true });
      }, 0);
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="dark sticky top-0 hidden h-screen lg:block">
        <SideNav meta={meta} section={section} onSelect={select} />
      </aside>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" aria-describedby={undefined} className="dark w-72 border-line p-0">
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          <SideNav meta={meta} section={section} onSelect={select} />
        </SheetContent>
      </Sheet>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-background">
          <div className="flex h-14 items-center gap-3 px-4 lg:px-8">
            <Button variant="ghost" size="icon" className="shrink-0 lg:hidden" aria-label="Open navigation" onClick={() => setDrawer(true)}>
              <Menu className="size-5" aria-hidden />
            </Button>
            <p className="min-w-0 truncate text-sm">
              <span className="font-medium">{meta.workspace}</span>
              <span className="hidden text-muted-foreground sm:inline"> / {meta.context}</span>
            </p>
            <div className="relative ml-auto w-44 shrink-0 sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label={meta.search} className="h-9 pl-8" />
            </div>
          </div>
          <nav ref={roleNav} aria-label="Preview as" className="flex items-center gap-5 overflow-x-auto border-t border-line px-4 lg:px-8">
            <span className="eyebrow shrink-0 text-muted-foreground">
              <span className="text-caution">Dubai demo</span> · Preview as
            </span>
            {ROLES.map((r) => (
              <Link
                key={r}
                href={`/review/${r}`} prefetch={false}
                aria-current={r === role ? "page" : undefined}
                className={cn(
                  "shrink-0 border-b-2 py-2.5 text-sm transition-colors -outline-offset-2",
                  r === role ? "border-signal text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {META[r].label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="px-4 py-8 lg:px-8 lg:py-10">
          <meta.View query={query} section={section} resetQuery={() => setQuery("")} />
        </main>
      </div>
    </div>
  );
}

/** Keyed by role so search text, filters, open sheets and edits reset on every switch. */
export function ReviewShell({ role }: { role: Role }) {
  return <div className="rv"><Workspace key={role} role={role} /><Feedback /></div>;
}
