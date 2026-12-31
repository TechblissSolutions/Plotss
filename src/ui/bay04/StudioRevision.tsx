"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";

export function StudioRevisionImage({ source, label, kind }: { source: string; label: string; kind: "image" | "pdf" | "file" }) {
  const [failed, setFailed] = useState(false);
  const hasImage = kind === "image" && !failed;
  return <figure className={hasImage ? "bay04-project-image" : "bay04-project-image-unavailable"}>
    {!hasImage ? <figcaption>
      {kind !== "image" && <strong className="block">{kind === "pdf" ? "PDF document" : "Project attachment"}</strong>}
      <span>Image preview unavailable. You can download the original file below.</span>
    </figcaption>
      : <Image unoptimized src={`${source}&view=image`} alt={label} fill sizes="(min-width: 960px) 50vw, 100vw" onError={() => setFailed(true)} />}
  </figure>;
}

export function StudioRevisionDecision({ projectId, revision, assetRevision }: { projectId: string; revision: number; assetRevision: number }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const command = useRef<{ id: string; operation: string; note: string }>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");

  async function decide(operation: "approve" | "request-revision") {
    if (pending.current) return;
    if (operation === "request-revision" && !note.trim()) {
      setMessage("Add a revision note before submitting your request.");
      return;
    }
    if (!command.current || command.current.operation !== operation || command.current.note !== note) {
      command.current = { id: crypto.randomUUID(), operation, note };
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/studio/projects", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, operation, expected: revision, eventId: command.current.id,
          payload: { assetRevision, ...(operation === "request-revision" && { note: note.trim() }) } }),
      });
      if (response.ok) {
        setMessage("Decision saved. Refreshing the current project.");
        router.refresh();
        return;
      }
      if (response.status === 404) setMessage("This project is no longer available to your account. Reload before trying again.");
      else if (response.status === 409) setMessage("The active revision changed or cannot be reviewed. Reload the project before trying again.");
      else setMessage("The decision could not be recorded. Check the project and retry.");
    } catch {
      setMessage("The connection was interrupted. Retry the same decision to check whether it was saved.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="space-y-3" aria-label="Revision decision">
    <label className="market-label">Note for revision {assetRevision}<textarea maxLength={1500} rows={4} disabled={!hydrated || busy}
      className="market-field" value={note} onChange={event => setNote(event.target.value)} placeholder="Identify the scene or asset detail to change" /></label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="market-secondary" disabled={!hydrated || busy} onClick={() => void decide("request-revision")}>Request revision</button>
      <details>
        <summary className="market-secondary">Review approval</summary>
        <p className="my-2 text-sm">Approve the currently submitted asset revision {assetRevision}.</p>
        <button type="button" disabled={!hydrated || busy} className="market-primary" onClick={() => void decide("approve")}>Approve revision</button>
      </details>
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
