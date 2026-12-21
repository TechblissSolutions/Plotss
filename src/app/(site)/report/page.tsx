import { getSession } from "@/lib/session";
import { ReportForm } from "./ReportForm";

export default async function ReportPage() {
  const session = await getSession();
  return <ReportForm canAttach={Boolean(session)} />;
}
