"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

type WorkspaceLink = { href: string; label: string };

export function WorkspaceNavigation({ entries }: { entries: WorkspaceLink[] }) {
  const pathname = usePathname();
  const shortcuts: Record<string, WorkspaceLink[]> = {
    "/dashboard/buyer": [
      { href: "#saved-h", label: "Shortlist" },
      { href: "#enquiries", label: "Enquiries and visits" },
    ],
    "/dashboard/seller": [
      { href: "#owner-availability", label: "Availability" },
      { href: "/post-listing", label: "Post a listing" },
    ],
    "/dashboard/broker": [
      { href: "#agency-enquiries", label: "Enquiry inbox" },
      { href: "#agency-inventory", label: "Agency listings" },
    ],
  };
  return <nav aria-label="Workspace navigation">
    {[...entries, ...(shortcuts[pathname] ?? [])].map(({ href, label }) => <Link
      key={href} href={href} aria-current={pathname === href ? "page" : undefined}
    >{label}</Link>)}
  </nav>;
}

export function WorkspaceSection({ entries }: { entries: WorkspaceLink[] }) {
  const pathname = usePathname();
  const section = entries.find(({ href }) => href === pathname)?.label;
  return <>{section ?? (pathname === "/studio/developer-preview" ? "Developer example"
    : pathname === "/post-listing" ? "Post a listing" : pathname.startsWith("/dashboard/edit/") ? "Edit listing" : "Workspace")}</>;
}

export function WorkspaceDrawer({ children, label }: { children: ReactNode; label: string }) {
  const pathname = usePathname();
  const panel = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => { panel.current?.close(); }, [pathname]);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) panel.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return <>
    <button ref={opener} type="button" aria-label={`Open ${label.toLowerCase()}`} aria-haspopup="dialog" aria-controls={id}
      className="bay04-workspace-menu-trigger" onClick={() => panel.current?.showModal()}>
      <Menu size={19} aria-hidden />
    </button>
    <dialog id={id} ref={panel} aria-label={label} className="bay04-workspace-drawer"
      onClose={() => { if (opener.current?.getClientRects().length) opener.current.focus(); }}
      onClick={(event) => {
        const clicked = event.target as Element;
        if (clicked === event.currentTarget || clicked.closest("a[href]")) panel.current?.close();
      }}>
      <div className="bay04-workspace-drawer-heading"><strong>{label}</strong>
        <button type="button" aria-label="Close menu" onClick={() => panel.current?.close()}><X size={19} aria-hidden /></button>
      </div>
      {children}
    </dialog>
  </>;
}
