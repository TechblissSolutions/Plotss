import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import Image from "next/image";
import { NotificationBell } from "@/components/NotificationBell";
import { SignOutButton } from "@/components/SignOutButton";
import { getContent } from "@/lib/content/store";
import { getNotifications } from "@/lib/db/notifications";
import { getSession } from "@/lib/session";
import { ContentProvider } from "@/ui/content";
import { agencyContextMarker, workspaceEnabled } from "@/lib/local-continuation";
import { AgencyContextRefresh } from "@/ui/dashboards/AgencyContextRefresh";
import { bay04Presentation } from "@/lib/bay04-preview";
import { WorkspaceNavigation, WorkspaceSection } from "@/ui/bay04/WorkspaceNavigation";
import { WorkspaceFrame } from "@/ui/bay04/WorkspaceFrame";
import "@/ui/bay04/bay04.css";

export const metadata: Metadata = { title: "My dashboard", robots: { index: false, follow: false } };

// Buyer / seller / broker dashboards live in the same tab as the marketplace, with their own simple top bar.
// TODO (post-launch): A unified /workspace route consolidating all dashboards is deferred to post-launch.
// (Only the super admin panel opens in a separate tab.)
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const [session, content] = await Promise.all([getSession(), getContent()]);
  const notifications = session ? await getNotifications(session.id) : [];
  const localWorkspace = workspaceEnabled();
  const contextVersion = localWorkspace ? (await cookies()).get(agencyContextMarker)?.value ?? "" : null;
  const redesigned = bay04Presentation() && Boolean(session);
  const entries = [
    ...(session?.canBuy ? [{ href: "/dashboard/buyer", label: "Buyer dashboard" }] : []),
    ...(session?.canSell ? [{ href: "/dashboard/seller", label: "Property inventory" }] : []),
    ...(session?.isBrokerStaff ? [{ href: "/dashboard/broker", label: "Agency dashboard" }] : []),
    ...(session?.agencyPermissions ? [{ href: "/dashboard/invitations", label: "Invitations" }] : []),
    ...(session?.isBrokerStaff && localWorkspace ? [{ href: "/dashboard/broker/crm", label: "Lead pipeline" }] : []),
    ...(localWorkspace ? [{ href: "/studio/sites", label: "Studio sites" }] : []),
    ...(session?.isAdmin ? [{ href: "/admin", label: "Admin panel" }] : []),
    { href: "/settings", label: "Settings" },
    { href: "/search", label: "Browse marketplace" },
  ];
  if (redesigned && session) {
    const workspace = session.isBrokerStaff ? "Agency account" : session.canBuy && session.canSell ? "Buyer and seller account"
      : session.canSell ? "Seller account" : session.canBuy ? "Buyer account" : "Plotss account";
    return <ContentProvider value={content}>
      {contextVersion !== null && <AgencyContextRefresh renderedVersion={contextVersion} />}
      <WorkspaceFrame name={session.name || "Your account"} workspace={workspace}
        section={<WorkspaceSection entries={entries} />} navigation={<WorkspaceNavigation entries={entries} />}
        actions={<>
          {session.isAdmin && <Link href="/admin" className="bay04-admin-link">Admin panel</Link>}
          <NotificationBell items={notifications} />
          <SignOutButton />
        </>}>
        {children}
      </WorkspaceFrame>
    </ContentProvider>;
  }
  return (
    <ContentProvider value={content}><div className="contents">
      {contextVersion !== null && <AgencyContextRefresh renderedVersion={contextVersion} />}
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:z-60 focus:bg-white focus:p-3">Skip to workspace</a>
      <header className="corridor-header border-b border-line">
        <div className="container-site flex min-h-16 flex-wrap items-center justify-between gap-2 py-2 sm:gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex h-11 w-24 items-center" aria-label="PLOTSS home">
              <Image alt="" src="/corridor/plotss.webp" width={250} height={97} className="h-auto w-full object-contain" />
            </Link>
            <Link href="/search" className="hidden text-sm text-stone hover:text-graphite sm:inline">Browse listings</Link>
            <Link href="/post-listing" className="hidden text-sm text-stone hover:text-graphite sm:inline">Post a listing</Link>
          </div>
          <div className="flex items-center gap-3 text-sm">
            {session?.agencyPermissions && <Link href="/dashboard/invitations" className="text-stone hover:text-graphite">Invitations</Link>}
            {session?.isAdmin && <Link href="/admin" className="text-clay">← Admin panel</Link>}
            {session && <NotificationBell items={notifications} />}
            {session && (
              <span className="hidden items-center gap-2 sm:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full paint-graphite text-xs font-bold text-ivory">{(session.name || "U")[0].toUpperCase()}</span>
                <span className="leading-tight">
                  <span className="block text-xs font-semibold text-graphite">{session.name}</span>
                  <span className="block text-[11px] uppercase tracking-wider text-stone">
                    {session.isAdmin ? "Admin" : session.isBrokerStaff ? "Broker Staff" : (session.canSell && session.canBuy) ? "Buyer & Seller" : session.canSell ? "Seller" : "Buyer"}
                  </span>
                </span>
              </span>
            )}
            <span className="rounded-sm border border-line px-3 py-1.5 text-xs font-semibold text-graphite hover:border-graphite [&_button]:text-graphite"><SignOutButton /></span>
          </div>
        </div>
        {session && (
          <nav aria-label="Workspace views" className="container-site flex flex-wrap gap-x-5 border-t border-line text-sm font-semibold">
            {session.canBuy && <Link href="/dashboard/buyer" className="market-link">Buyer dashboard</Link>}
            {session.canSell && <Link href="/dashboard/seller" className="market-link">Seller dashboard</Link>}
            {session.isBrokerStaff && <Link href="/dashboard/broker" className="market-link">Agency dashboard</Link>}
            {localWorkspace && <Link href="/studio/sites" className="market-link">Studio sites</Link>}
            <Link href="/settings" className="market-link">Settings</Link>
          </nav>
        )}
      </header>
      <div id="workspace-content" tabIndex={-1} className="flex-1 bg-ivory">{children}</div>
    </div></ContentProvider>
  );
}
