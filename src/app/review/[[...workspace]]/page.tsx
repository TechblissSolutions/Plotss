import Link from "next/link";
import { notFound } from "next/navigation";
import { visualReviewOrigin } from "@/lib/visual-review";
import { WorkspaceFrame } from "@/ui/bay04/WorkspaceFrame";
import { WorkspaceNavigation } from "@/ui/bay04/WorkspaceNavigation";
import { WarehouseReview } from "@/ui/bay04/WarehouseReview";
import "@/ui/bay04/bay04.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plotss visual review", robots: { index: false, follow: false } };

// This gallery renders the workspace shell with illustrative records and never creates an application session.
const workspaces = [
  { id: "buyer", label: "Buyer", heading: "Your property search", sections: ["Shortlist", "Enquiries and visits"], records: ["Sahibabad industrial plot", "Warehouse access checklist"] },
  { id: "owner", label: "Owner", heading: "Your listings", sections: ["Inventory", "Availability"], records: ["Industrial parcel · Published", "Warehouse · Availability review"] },
  { id: "broker", label: "Broker", heading: "Broker workspace", sections: ["Assigned enquiries", "Follow-up"], records: ["Loading access question", "Confirm visit availability"] },
  { id: "agency", label: "Agency", heading: "Agency operations", sections: ["Agency inventory", "Lead assignment"], records: ["NCR inventory review", "Lease enquiry · Unassigned"] },
  { id: "developer", label: "Developer", heading: "Development portfolio", sections: ["Illustrative projects", "Milestones"], records: ["Logistics park concept", "Planning and approvals"] },
  { id: "studio", label: "Studio", heading: "Your Studio projects", sections: ["Projects", "Revisions"], records: ["Warehouse walkthrough", "Industrial site media review"] },
  { id: "admin", label: "Super Admin", heading: "Verification queue", sections: ["Listing cases", "Operations"], records: ["Industrial land evidence review", "Warehouse facts pending"] },
];

export default async function VisualReviewPage({ params }: { params: Promise<{ workspace?: string[] }> }) {
  if (!visualReviewOrigin()) notFound();
  const { workspace = [] } = await params;
  if (workspace.length === 1 && workspace[0] === "warehouse") return <WarehouseReview />;
  const current = workspace.length ? workspaces.find(item => item.id === workspace[0]) : workspaces[0];
  if (!current || workspace.length > 1) notFound();

  return <WorkspaceFrame name="Illustrative workspace" workspace={current.label} section={current.heading}
    navigation={<WorkspaceNavigation entries={workspaces.map(item => ({ href: `/review/${item.id}`, label: item.label }))} />}
    actions={<Link className="market-secondary" href="/search">Marketplace</Link>}>
    <main className="space-y-5 px-4 py-5 sm:px-7">
      <header className="border-b border-line">
        <p className="bay04-eyebrow">Visual review</p>
        <h1>{current.heading}</h1>
        <p className="mt-2 text-sm text-stone">Illustrative records for design review. Account access and workspace actions are disabled.</p>
        <Link className="market-link mt-2 inline-block text-sm" href="/review/warehouse">Review the original warehouse renderer</Link>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        {current.sections.map((section, index) => <section key={section} className="rounded-md border border-line bg-white p-4">
          <h2 className="market-heading">{section}</h2>
          <p className="mt-3 border-t border-line pt-3 text-sm">{current.records[index]}</p>
        </section>)}
      </div>
    </main>
  </WorkspaceFrame>;
}
