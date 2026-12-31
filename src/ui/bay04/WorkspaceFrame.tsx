import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { WorkspaceDrawer } from "./WorkspaceNavigation";

type Props = {
  name: string;
  workspace: string;
  section: ReactNode;
  navigation: ReactNode;
  actions: ReactNode;
  children: ReactNode;
  contentId?: string;
  search?: ReactNode;
};

export function WorkspaceFrame({ name, workspace, section, navigation, actions, children, contentId = "workspace-content", search }: Props) {
  return <div className="bay04-workspace">
    <a href={`#${contentId}`} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-60 focus:bg-white focus:p-3">Skip to workspace</a>
    <aside className="bay04-rail">
      <Link href="/" className="bay04-rail-brand" aria-label="Plotss home">
        <Image src="/logo-icon.png" alt="" width={34} height={34} />
        <span>Plotss</span>
      </Link>
      <p className="bay04-rail-identity"><span>{workspace}</span><strong>{name}</strong></p>
      {navigation}
    </aside>
    <header className="bay04-workspace-top">
      <WorkspaceDrawer label={`${workspace} menu`}>{navigation}</WorkspaceDrawer>
      <div className="bay04-workspace-location"><span>{workspace}</span><strong>{section}</strong></div>
      {search}
      <div className="bay04-workspace-actions">{actions}</div>
    </header>
    <div id={contentId} tabIndex={-1} className="bay04-workspace-content">{children}</div>
  </div>;
}
