import { notFound } from "next/navigation";
import { visualReviewOrigin } from "@/lib/visual-review";
import { WarehouseReview } from "@/ui/bay04/WarehouseReview";
import { ReviewShell } from "@/ui/client-review/Shell";
import { ROLES } from "@/ui/client-review/review-data";
import "@/ui/bay04/bay04.css";
import "@/ui/client-review/review.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Plotss visual review", robots: { index: false, follow: false } };

export default async function VisualReviewPage({ params }: { params: Promise<{ workspace?: string[] }> }) {
  if (!visualReviewOrigin()) notFound();
  const { workspace = [] } = await params;
  if (workspace.length === 1 && workspace[0] === "warehouse") return <WarehouseReview />;
  const role = ROLES.find(item=>item===(workspace[0] || "buyer"));
  if (!role || workspace.length > 1) notFound();
  return <ReviewShell role={role} />;
}
