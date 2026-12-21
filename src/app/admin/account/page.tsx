import { requireAdmin } from "@/lib/auth";
import { AccountForm } from "./AccountForm";

export default async function AdminAccountPage() {
  await requireAdmin();
  return <AccountForm />;
}
