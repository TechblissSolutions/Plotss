import { getSession } from "@/lib/session";
import { ReportForm } from "./ReportForm";

export const metadata = { title: "Report a problem", robots: { index: false, follow: false } };

type Query = { property_id?: string | string[]; user_id?: string | string[] };

const first = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;

export default async function ReportPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [session, target] = await Promise.all([getSession(), searchParams]);
  return <ReportForm canAttach={Boolean(session)} propertyId={first(target.property_id)} userId={first(target.user_id)} />;
}
