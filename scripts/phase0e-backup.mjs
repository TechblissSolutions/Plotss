import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const account = "00000000-0000-4000-8000-000000000621";
const reportId = "00000000-0000-4000-8000-000000000622";
const noteId = "00000000-0000-4000-8000-000000000623";
const description = "Phase 0E synthetic backup and restore fixture.";
const fixture = Buffer.from("%PDF-1.4\n% Local complaint evidence backup fixture\n%%EOF\n");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

function value(result, message) {
  if (result.error || result.data == null) throw new Error(message);
  return result.data;
}

async function readRows(service) {
  const [report, evidence, note] = await Promise.all([
    service.from("reports").select("*").eq("id", reportId).single(),
    service.from("report_evidence").select("*").eq("report_id", reportId).single(),
    service.from("report_notes").select("*").eq("id", noteId).single(),
  ]);
  return { report: value(report, "Fixture report is missing."), evidence: value(evidence, "Fixture evidence is missing."),
    note: value(note, "Fixture review note is missing.") };
}

export async function rehearseComplaintBackup({ command, root, service, fingerprint, seed, backupWorkdir }) {
  const parent = backupWorkdir ?? join(root, ".supabase-local", "phase0e");
  if (realpathSync(parent) !== parent) throw new Error("The backup folder must be the owned source workdir.");
  const path = join(parent, "complaint-rehearsal.json");
  const bucket = service.storage.from("complaint-evidence");
  const put = async (key, bytes) => value(await bucket.upload(key, bytes, { contentType: "application/pdf", upsert: true }), "Could not write fixture bytes.");
  const read = async (key) => Buffer.from(await value(await bucket.download(key), "Could not recover fixture bytes.").arrayBuffer());
  const createPrincipal = () => seed(`insert into auth.users(id,email,aud,role)
    values ('${account}','phase0e-backup@example.invalid','authenticated','authenticated') on conflict (id) do nothing;`);

  if (command === "backup-fixture") {
    createPrincipal();
    const staged = value(await service.rpc("open_complaint_submission", {
      attempt: reportId, reporter: account, contact: null, listing: null, subject: account, category_value: "other",
      description_value: description, severity_value: "medium",
      attachment: { name: "fixture.pdf", type: "application/pdf", size: fixture.length, digest: digest(fixture) },
    }), "Could not prepare the synthetic backup fixture.");
    if (staged.code !== "ok" || !staged.path?.startsWith(`${reportId}/`)) throw new Error("Invalid backup fixture state.");
    await put(staged.path, fixture);
    if (!value(await service.rpc("finish_complaint_attachment", { attempt: reportId, reporter: account }), "Fixture attachment did not complete.")) {
      throw new Error("Fixture attachment remained pending.");
    }
    value(await service.from("report_notes").upsert({ id: noteId, report_id: reportId, note: "Synthetic review record" }, { ignoreDuplicates: true }).select("id"),
      "Could not create the fixture review note.");
    const rows = await readRows(service);
    const bytes = await read(staged.path);
    if (!bytes.equals(fixture)) throw new Error("The source attachment differs from the local fixture.");
    writeFileSync(path, JSON.stringify({ fingerprint, rows, bytes: bytes.toString("base64") }), { flag: "wx" });
    console.log(`Exported one synthetic report, review note and ${bytes.length} private attachment bytes.`);
    return;
  }

  if (realpathSync(path) !== path || statSync(path).size > 16_384) throw new Error("Unexpected fixture backup file.");
  const saved = JSON.parse(readFileSync(path, "utf8"));
  const { report, note, evidence } = saved.rows;
  const bytes = Buffer.from(saved.bytes, "base64");
  if (saved.fingerprint !== fingerprint || report.id !== reportId || report.reporter_id !== account || report.reported_user_id !== account ||
      report.description !== description || note.id !== noteId || note.report_id !== reportId || evidence.report_id !== reportId ||
      evidence.uploaded_by !== account || !evidence.ready || evidence.file_type !== "application/pdf" ||
      !new RegExp(`^${reportId}/[a-f0-9-]{36}$`).test(evidence.file_path) ||
      !bytes.equals(fixture) || digest(bytes) !== evidence.content_digest) throw new Error("The backup did not match the expected synthetic fixture.");

  createPrincipal();
  for (const [table, row] of [["reports", report], ["report_notes", note], ["report_evidence", evidence]]) {
    value(await service.from(table).upsert(row, { ignoreDuplicates: true }).select("id"), "Could not import a fixture record.");
  }
  await put(evidence.file_path, bytes);
  const restored = await readRows(service);
  if (JSON.stringify(restored) !== JSON.stringify(saved.rows) || !(await read(evidence.file_path)).equals(bytes)) {
    throw new Error("The restored report, review note or private bytes differ from the backup.");
  }
  console.log(`Verified exact report, evidence metadata and review rows and ${bytes.length} private attachment bytes on the separate owned project.`);
}
