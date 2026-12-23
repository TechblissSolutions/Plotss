import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";
import { redirect } from "next/navigation";
import { clerkRuntime } from "@/lib/identity/runtime";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default function Page() {
  if (clerkRuntime()) redirect("/login");
  return (
    <main className="container-site py-7 sm:py-12">
      <div className="mx-auto w-full max-w-md rounded-md border border-line bg-white p-4 sm:p-6">
        <h1 className="market-heading">Choose a new password</h1>
        <p className="mt-1 text-sm text-stone">This only works from the link we emailed you.</p>
        <div className="mt-6">
          <ResetPasswordForm />
        </div>
      </div>
    </main>
  );
}
