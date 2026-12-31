import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const key = (number) => `00000000-0000-4000-8000-000000009${number}`;
const [client, producer, project, agency, listing, lead, invoice, request, event] = [701, 702, 703, 704, 705, 706, 707, 708, 709].map(key);
const assetPath = `${project}/${request}.pdf`;
const asset = Buffer.from("%PDF-1.4\n% Plotss synthetic Studio recovery attachment\n%%EOF\n");
const digest = (data) => createHash("sha256").update(data).digest("hex");
const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
const fixtures = [
  ["public.profiles", "id", client, { id:client, full_name:"Synthetic recovery client" }],
  ["public.profiles", "id", producer, { id:producer, full_name:"Synthetic recovery producer" }],
  ["public.broker_profiles", "id", agency, { id:agency, name:"Synthetic recovery agency", user_id:producer, status:"active" }],
  ["public.account_capabilities", "user_id", producer, { user_id:producer, can_buy:true, can_sell:true, is_broker_staff:true,
    broker_id:agency, agency_role:"owner", agency_status:"active", agency_inventory:true }],
  ["public.properties", "id", listing, { id:listing, title:"Synthetic recovery warehouse", slug:"synthetic-recovery-warehouse",
    listing_type:"lease", area_unit:"acre", owner_id:producer, broker_id:agency, status:"live" }],
  ["public.enquiries", "id", lead, { id:lead, property_id:listing, buyer_id:client, assignee_id:producer,
    kind:"enquiry", message:"Synthetic recovery callback", assignment_version:1 }],
  ["plotss_studio.clients", "account_id", client, { account_id:client }, ["created_at"]],
  ["plotss_studio.projects", "id", project, { id:project, client_id:client, request_id:request,
    title:"Synthetic recovery Studio project", brief:"Verify local restore", subtype:"warehouse",
    stage:"assets", revision:4, asset_revision:1 }, ["created_at"]],
  ["plotss_studio.members", "project_id", project, { project_id:project, account_id:producer, role:"producer" }],
  ["plotss_studio.assets", "project_id", project, { project_id:project, label:"Synthetic inspection sheet" }],
  ["plotss_studio.asset_versions", "project_id", project, { project_id:project, revision:1,
    label:"Synthetic inspection sheet", object_path:assetPath }],
  ["plotss_studio.quotations", "project_id", project, { project_id:project, package_code:"essentials", package_version:1,
    currency:"AED", setup_minor:79900, monthly_minor:9900 }],
  ["plotss_studio.invoices", "id", invoice, { id:invoice, project_id:project, period:0, quote_version:1, currency:"AED",
    total_minor:79900, captured_minor:20000, returned_minor:0, sequence:1, state:"open", due_at:"2099-01-01T00:00:00+00:00" },
    ["created_at"]],
  ["plotss_studio.billing_events", "invoice_id", invoice, { invoice_id:invoice, event_id:event, sequence:1,
    kind:"installment", amount_minor:20000 }, ["occurred_at"]],
  ["plotss_crm.leads", "enquiry_id", lead, { enquiry_id:lead, stage:"contacted", revision:1 }],
  ["plotss_crm.activity", "enquiry_id", lead, { enquiry_id:lead, event_id:event, author:producer, revision:1,
    assignment_version:1, requested_stage:"contacted", note:"Synthetic recovery CRM note" }, ["occurred_at"]],
];

function writeRows(sql, rows) {
  const commands = fixtures.map(([table, keyColumn, , expected, dates = []], index) => {
    const cols = [...Object.keys(expected), ...dates.filter(column => column in rows[index])];
    const action = ["public.profiles", "public.account_capabilities"].includes(table) ?
      `on conflict (${keyColumn}) do update set ${cols.filter(column => column !== keyColumn).map(column => `${column}=excluded.${column}`)}` :
      "on conflict do nothing";
    return `insert into ${table} (${cols}) select ${cols}
      from jsonb_populate_record(null::${table},${quote(JSON.stringify(rows[index]))}) ${action};`;
  });
  sql(`begin;
    insert into auth.users(id,email,aud,role) values
      ('${client}','recovery-client@example.invalid','authenticated','authenticated'),
      ('${producer}','recovery-producer@example.invalid','authenticated','authenticated') on conflict(id) do nothing;
    ${commands.join("\n")}
    commit;`);
}

function validateRows(rows) {
  return Array.isArray(rows) && rows.length === fixtures.length && rows.every((row, index) => {
    const [, , , expected, dates = []] = fixtures[index];
    return row && Object.keys(row).length === Object.keys(expected).length + dates.length &&
      Object.entries(expected).every(([column, value]) => row[column] === value) &&
      dates.every((column) => typeof row[column] === "string" && Number.isFinite(Date.parse(row[column])));
  });
}

function readRows(sql) {
  const projections = fixtures.map(([table, match, value, expected, dates = []]) =>
    `(select to_jsonb(row) from (select ${[...Object.keys(expected), ...dates]} from ${table}
      where ${match}='${value}') row)`);
  const rows = JSON.parse(sql(`select jsonb_build_array(${projections});`));
  if (!validateRows(rows)) throw new Error("The database rows did not match the fixed synthetic fixture.");
  return rows;
}

export async function rehearseContinuationBackup({ command, service, fingerprint, backupWorkdir, sql }) {
  const path = join(backupWorkdir, "continuation-recovery.json");
  const bucket = service.storage.from("studio-assets");
  const read = async () => {
    const { data, error } = await bucket.download(assetPath);
    if (error || !data) throw new Error("The private synthetic Studio asset could not be read.");
    return Buffer.from(await data.arrayBuffer());
  };
  const put = async (bytes) => {
    const { error } = await bucket.upload(assetPath, bytes, { contentType: "application/pdf", upsert: true });
    if (error) throw new Error("The private synthetic Studio asset could not be written.");
  };
  if (command === "backup-fixture") {
    writeRows(sql, fixtures.map(([, , , row]) => row));
    await put(asset);
    const rows = readRows(sql);
    const bytes = await read();
    if (!bytes.equals(asset)) throw new Error("The source Studio bytes differ from the synthetic asset.");
    writeFileSync(path, JSON.stringify({ fingerprint, rows, bytes: bytes.toString("base64"), digest: digest(bytes) }), { flag:"wx" });
    console.log(`Exported ${rows.length} scoped Studio, account, CRM and billing rows and ${bytes.length} private Studio bytes.`);
    return;
  }
  if (realpathSync(path) !== path || statSync(path).size > 20_000) throw new Error("Unexpected synthetic continuation backup file.");
  const saved = JSON.parse(readFileSync(path, "utf8"));
  const bytes = Buffer.from(saved.bytes, "base64");
  if (saved.fingerprint !== fingerprint || !bytes.equals(asset) || saved.digest !== digest(bytes) ||
      !validateRows(saved.rows)) throw new Error("The backup did not match the scoped synthetic continuation fixture.");
  writeRows(sql, saved.rows);
  await put(bytes);
  if (JSON.stringify(readRows(sql)) !== JSON.stringify(saved.rows)) throw new Error("The restored Studio, account, CRM or billing rows differ.");
  if (!(await read()).equals(bytes)) throw new Error("The restored private Studio asset bytes differ.");
  console.log(`Verified ${saved.rows.length} exact scoped Studio, account, CRM and billing rows and ${bytes.length} private Studio bytes independently.`);
}
