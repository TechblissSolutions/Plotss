"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { changeAreaEvidence } from "@/app/(app)/availability-actions";
import { useClerkBrowserSession } from "@/components/ClerkBrowserSession";
import { supabaseBrowser, supabaseBrowserForToken } from "@/lib/supabase/client";
import type { EditableAreaEvidence } from "@/lib/verification";
import { useHydrated } from "@/lib/use-hydrated";

const fileExtensions: Readonly<Record<string, string>> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png",
};
const button = "rounded-sm border border-line px-3 py-2 text-sm font-semibold disabled:opacity-60";

function EvidenceDocument({ listing, account, document }: { listing: string; account: string; document: EditableAreaEvidence }) {
  const clerk = useClerkBrowserSession();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const remove = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "remove";
    const file = new FormData(form).get("evidence");
    const extension = file instanceof File ? fileExtensions[file.type] : undefined;
    if (!remove && (!(file instanceof File) || !extension || file.size === 0 || file.size > 10 * 1024 * 1024)) {
      setMessage("Choose a PDF, JPG or PNG up to 10 MB.");
      return;
    }
    setPending(true);
    setMessage("");
    let path: string | null = null;
    try {
      if (!remove && file instanceof File) {
        const attempt = crypto.randomUUID();
        path = `${account}/listing-${attempt}/${crypto.randomUUID()}.${extension}`;
        const client = clerk ? supabaseBrowserForToken(clerk.getToken) : supabaseBrowser();
        const { error } = await client.storage.from("listing-docs").upload(path, file, { contentType: file.type });
        if (error) throw new Error("Private upload failed");
      }
      const outcome = await changeAreaEvidence(listing, document, path);
      if (outcome !== "saved") {
        setMessage(outcome === "conflict" ? "The document changed. Review the current attachment and try again." : "The document could not be changed. Check your access and try again.");
      } else {
        form.reset();
        setMessage(remove ? "Evidence removed from the listing." : "Private evidence saved for review.");
      }
    } catch {
      setMessage("The response was interrupted. Check the current attachment before retrying.");
    } finally {
      router.refresh();
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="space-y-2 rounded-sm border border-line p-3">
    <fieldset disabled={!hydrated || pending} className="space-y-2">
      <legend className="font-semibold">{document.kind}</legend>
      <p className="text-sm">{document.attached ? "Attachment on file" : "No attachment"}</p>
      <label className="block text-sm">{document.kind} file
        <input className="mt-1 block w-full text-sm" type="file" name="evidence" accept="application/pdf,image/jpeg,image/png" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={button}>{document.attached ? "Replace evidence" : "Attach evidence"}</button>
        {document.attached && <button className={button} value="remove">Remove evidence</button>}
      </div>
    </fieldset>
    <p aria-live="polite" role="status" className="text-sm">{pending ? "Saving evidence…" : message}</p>
  </form>;
}

export function AreaEvidenceEditor({ listing, account, evidence }: { listing: string; account: string; evidence: EditableAreaEvidence[] }) {
  return <section aria-label="Private area evidence" className="mt-6 space-y-3 rounded-sm border border-line p-4">
    <h2 className="text-lg font-semibold">Private area evidence</h2>
    <p className="text-sm text-stone">Replacing or removing evidence ends any current area match based on that attachment.</p>
    {evidence.map((document) => <EvidenceDocument key={document.kind} listing={listing} account={account} document={document} />)}
  </section>;
}
