import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { clerkCredentialNames, getClerkCheckConfig } from "./clerk-check/config.mjs";
import { createClient } from "@supabase/supabase-js";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const sourceDir = join(root, "supabase");
const phase = process.env.PLOTSS_LOCAL_DB_PHASE ?? "phase0a";
if (!["phase0a", "phase0b2", "phase0c", "phase0d", "phase0e", "phase0e-restore", "phase1a", "phase1b-baseline", "phase1b", "phase1c", "phase2", "phase3"].includes(phase)) throw new Error("Choose a supported disposable phase.");
const phase8Restore = process.env.PLOTSS_PHASE8_RESTORE === "1";
const work = join(root, ".supabase-local", phase8Restore ? "phase8-restore" : phase);
const generated = join(work, "supabase");
const migrationDir = join(generated, "migrations");
const marker = join(work, "plotss-local.json");
const cliVersion = "2.75.0";
const isPhase3 = phase === "phase3";
const parallelPhase6 = process.env.PLOTSS_PHASE6_LOCAL === "1";
const parallelPhase8 = process.env.PLOTSS_PHASE8_LOCAL === "1";
const continuation = process.env.PLOTSS_LOCAL_CONTINUATION === "1";
const continuationBaseline = process.env.PLOTSS_CONTINUATION_BASELINE === "1";
const continuationFresh = process.env.PLOTSS_CONTINUATION_FRESH === "1";
const continuationRestore = continuation && phase8Restore;
const parallelRuntime = parallelPhase6 || parallelPhase8;
if (parallelPhase6 && parallelPhase8) throw new Error("Select only one parallel local stack.");
const isPhase2 = phase === "phase2" || isPhase3;
const isPhase1c = phase === "phase1c" || isPhase2;
const isPhase1b = phase === "phase1b" || isPhase1c;
const loopbackOnly = isPhase1b || phase === "phase1b-baseline";
const isPhase1a = phase === "phase1a" || loopbackOnly;
const isPhase0e = phase === "phase0e" || phase === "phase0e-restore" || isPhase1a;
const marketplacePhase = phase === "phase0d" || isPhase0e;
const agencyPhase = phase === "phase0c" || marketplacePhase;
// Phase 3 uses the existing migration's exact local issuer after Phase 2 has stopped.
// Independent workdir, project labels and health checks keep ownership separate.
const offset = continuationRestore ? 200 : continuationFresh ? 300 : continuation ? 400 : phase8Restore ? 300 : parallelPhase8 ? 500 : parallelPhase6 ? 600 : ({ phase0d: 100, phase0e: 200, "phase0e-restore": 300, phase1a: 400, "phase1b-baseline": 400, phase1b: 500, phase1c: 600, phase2: 700, phase3: 700 }[phase] ?? 0);
const ports = [55430, 55431, 55432, 55433, 55434, 55437].map((port) => port + offset);
const [, apiPort, dbPort] = ports;
const command = process.argv[2] ?? "check";
const clerkMode = process.env.PLOTSS_AUTH_PROVIDER === "clerk";
if (clerkMode && phase === "phase0a") throw new Error("Clerk requires an owned identity-enabled database.");
const productionPreview = command === "preview";
const freshBay04Preview = productionPreview && continuationFresh && process.env.PLOTSS_PHASE7_BAY04 === "1" &&
  process.env.PLOTSS_AUTH_PROVIDER === "supabase" && Boolean(process.env.PLOTSS_LOCAL_RELEASE_SNAPSHOT);
const appPort = freshBay04Preview ? 43248 : continuationFresh ? 43246 : continuation ? 43245 : parallelPhase8 ? 43243 : parallelPhase6 ? 43237 : ({ phase0d: 43223, phase0e: 43226, "phase0e-restore": 43228, phase1a: 43231, "phase1b-baseline": 43232, phase1b: 43233, phase1c: 43234, phase2: 43235, phase3: 43236 }[phase] ?? 43220);
const apiUrl = `http://127.0.0.1:${apiPort}`;
const appHost = clerkMode || (phase !== "phase0a" && command === "dev") ? "localhost" : "127.0.0.1";
const appUrl = `http://${appHost}:${appPort}`;
if (process.argv.length > 3 || !["check", "prepare", "start", "advance", "replay", "upgrade", "verify", "test", "studio-contract", "pilot", "browser", "release-browser", "warehouse-browser", "industrial-browser", "verification-browser", "matching-browser", "recovery-browser", "journey-browser", "agency-browser", "agency-rollback", "clerk-agency", "clerk-agency-continuity", "clerk-browser", "rollback-browser", "clerk-continuity", "backup-fixture", "restore-fixture", "benchmark", "dev", "preview", "stop", "continuation-seed", "continuation-test", "continuation-enable", "continuation-browser", "continuation-drain", "continuation-watch"].includes(command)) {
  throw new Error("Choose a supported local stack or verification command without extra arguments.");
}
if (["advance", "agency-browser", "agency-rollback", "clerk-agency", "clerk-agency-continuity"].includes(command) && !agencyPhase) throw new Error("Select an owned agency project.");
if (command === "journey-browser" && !marketplacePhase) throw new Error("Select an owned marketplace project.");
if (command === "release-browser" && phase !== "phase0e" && !isPhase1a) throw new Error("Select an owned release project.");
if (command === "warehouse-browser" && !isPhase1a) throw new Error("Select the owned Phase 1A project.");
if (command === "industrial-browser" && !isPhase1b) throw new Error("Select the owned Phase 1B project.");
if (command === "verification-browser" && !isPhase1c) throw new Error("Select the owned Phase 1C project.");
if (command === "matching-browser" && !isPhase2) throw new Error("Select the owned Phase 2 project.");
const recoveryBrowser = command === "recovery-browser";
const phase4Snapshot = isPhase3 && dirname(root) === realpathSync(tmpdir()) &&
  /^plotss-phase4-synthetic-[a-f0-9]{32}$/.test(basename(root));
if (parallelRuntime && (!phase4Snapshot || clerkMode)) throw new Error("The parallel stack requires an owned synthetic snapshot and Supabase Auth.");
if ((continuation && !parallelPhase8) || (continuationRestore && (continuationFresh || continuationBaseline)) ||
    (continuationFresh && (!continuation || continuationBaseline ||
      (!freshBay04Preview && !["start", "verify", "replay", "stop", "test", "browser", "continuation-enable", "continuation-browser", "release-browser", "recovery-browser"].includes(command)))) ||
    (continuationBaseline && (!continuation || !["start", "verify", "continuation-seed"].includes(command))) ||
    (command.startsWith("continuation-") && (!continuation || continuationBaseline !== (command === "continuation-seed")))) {
  throw new Error("The continuation uses its own guarded local Supabase stack and migration mapping.");
}
if (phase8Restore && (!parallelPhase8 || !["check", "start", "verify", "restore-fixture", "stop"].includes(command))) {
  throw new Error("The Phase 8 restore instance only supports owned local restore and validation commands.");
}
if (command === "studio-contract" && !parallelPhase8) throw new Error("Studio contract checks require the owned Phase 8 stack.");
if (command === "pilot" && (!phase4Snapshot || clerkMode)) {
  throw new Error("The pilot requires the separate Phase 4 synthetic checkout and Supabase mode.");
}
if (productionPreview && (!phase4Snapshot || clerkMode)) {
  throw new Error("The production preview requires the separate Phase 4 synthetic checkout and Supabase mode.");
}
const bay04Recovery = recoveryBrowser && phase4Snapshot && continuation && process.env.PLOTSS_PHASE7_BAY04 === "1";
if (recoveryBrowser && (!isPhase3 || dirname(root) !== realpathSync(tmpdir()) ||
    (!/^plotss-phase31-synthetic-[a-f0-9]{32}$/.test(basename(root)) && !phase4Snapshot) || (process.env.PLOTSS_LOCAL_RELEASE_SNAPSHOT && !bay04Recovery))) {
  throw new Error("Recovery browser checks require a separate synthetic checkout.");
}
if ((command === "backup-fixture" && phase !== "phase0e" && !phase4Snapshot) ||
    (command === "restore-fixture" && phase !== "phase0e-restore" && !phase4Snapshot) ||
    (command === "benchmark" && phase !== "phase0e-restore" && !isPhase1a)) {
  throw new Error("Select the dedicated Phase 0E source or restore project for the corresponding fixture command.");
}
if (command === "benchmark" && process.env.PLOTSS_BENCH_MODE === "candidate" && !phase4Snapshot) {
  throw new Error("Candidate-only benchmarking requires the separate Phase 4 synthetic checkout.");
}
if (command === "upgrade" && phase === "phase0a") throw new Error("The upgrade rehearsal requires an owned Phase 0B.2 or 0C project.");
const clerkBrowser = ["clerk-browser", "clerk-continuity", "clerk-agency", "clerk-agency-continuity"].includes(command);
const supabaseBrowser = recoveryBrowser || ["browser", "release-browser", "warehouse-browser", "industrial-browser", "verification-browser", "matching-browser", "journey-browser", "rollback-browser", "agency-browser", "agency-rollback", "continuation-browser"].includes(command);
if (clerkBrowser && !clerkMode) throw new Error("Select the Clerk provider to run the Phase 0B.2 browser suite.");
if (supabaseBrowser && clerkMode) throw new Error("Run the Supabase browser suite with PLOTSS_AUTH_PROVIDER=supabase.");
if (command === "rollback-browser" && phase === "phase0a") throw new Error("Select an identity-enabled disposable project to verify rollback.");

function readLocalClerk() {
  const files = [".env.local", ".env"].map((name) => {
    const file = join(root, name);
    return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  });
  const names = [...clerkCredentialNames, "PLOTSS_CLERK_TEST_EMAIL"];
  const credentials = Object.fromEntries(names.map((name) => [name, process.env[name] ?? files[0][name] ?? files[1][name]]));
  const config = getClerkCheckConfig(credentials);
  if (!config) throw new Error("Configure matching Clerk development keys and issuer for the Phase 0B.2 stack.");
  return { credentials, ...config };
}

function releaseAppRoot() {
  const path = process.env.PLOTSS_LOCAL_RELEASE_SNAPSHOT;
  if (!path) return root;
  const dir = realpathSync(path);
  const bay04Preview = productionPreview && continuation && isPhase3 && process.env.PLOTSS_PHASE7_BAY04 === "1";
  if ((phase !== "phase0e" && !isPhase1a) || (!supabaseBrowser && !clerkBrowser && !bay04Preview) ||
      dirname(dir) !== realpathSync(tmpdir()) || !(isPhase3 ? /^plotss-phase3-(?:baseline|final)-[a-f0-9]{32}$/.test(basename(dir)) : basename(dir).startsWith(isPhase2 ? "plotss-phase2-final-" : isPhase1c ? "plotss-phase1c-final-" : isPhase1b ? "plotss-phase1b-final-" : isPhase1a ? "plotss-phase1a-final-" : "plotss-phase0e-final-")) ||
      !existsSync(join(dir, "candidate-files.txt")) || !existsSync(join(dir, "node_modules", "next", "package.json")) ||
      [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local", ".git"].some((name) => existsSync(join(dir, name)))) {
    throw new Error("Release browser checks require the isolated Phase 0E snapshot.");
  }
  return dir;
}

const localClerk = parallelRuntime ? { issuer: "https://plotss-phase6-disabled.accounts.dev" }
  : phase === "phase0a" ? null : readLocalClerk();

function renderConfig(id) {
  let base = readFileSync(join(sourceDir, "local-config.toml"), "utf8").replace("__PLOTSS_LOCAL_ID__", id);
    if (offset) base = base.replace(/\b5543[0-7]\b/g, (port) => String(Number(port) + offset))
      .replaceAll("43220", String(freshBay04Preview ? 43246 : appPort));
  if (continuationFresh) base += "\n[auth.mfa.totp]\nenroll_enabled = true\nverify_enabled = true\n";
  if (!localClerk || parallelRuntime) return base;
  const provider = readFileSync(join(sourceDir, "local-clerk-config.toml"), "utf8")
    .replace("__PLOTSS_CLERK_DOMAIN__", new URL(localClerk.issuer).hostname);
  return base + "\n" + provider;
}

function renderMigrations() {
  const mapping = JSON.parse(readFileSync(join(sourceDir, "fresh-migrations.json"), "utf8"));
  const originals = readdirSync(join(sourceDir, "migrations")).filter((name) => name.endsWith(".sql"));
  const seen = new Set();
  let previous = "";
  const files = mapping.map(([version, original]) => {
    if (!/^\d{14}$/.test(version) || version <= previous || !originals.includes(original) || seen.has(original)) {
      throw new Error("Invalid migration mapping. Use unique ordered versions and exact source file names.");
    }
    seen.add(original);
    previous = version;
    let sql = readFileSync(join(sourceDir, "migrations", original), "utf8");
    if (original === "0002_listings_cms_seo.sql") {
      const legacyBootstrap = /\r?\n-- 7\. Make the first admin[^\n]*\r?\nupdate profiles set role = 'admin'\r?\nwhere id = \(select id from auth\.users where email = '[^']+'\);\s*$/;
      if (!legacyBootstrap.test(sql)) throw new Error("Review the changed historical admin bootstrap.");
      sql = sql.replace(legacyBootstrap, "\n");
    }
    if (original === "0004_multi_client.sql") {
      sql = sql.replace(/\r?\n-- The existing global `admin` role \([^\n]*, see 0002\) is unchanged and remains the one\r?\n-- super-admin who can see and manage every client on the platform\./,
        "\n-- Global administrators can see and manage every client on the platform.");
    }
    if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(sql)) throw new Error("Review an email address in fresh migration " + original + ".");
    return { version, name: version + "_" + original.replace(/^\d+_/, ""), sql };
  });
  if (originals.some((file) => !seen.has(file))) throw new Error("A source migration is missing from the fresh mapping.");
  const last = { phase0a: "20261218090017", phase0b2: "20261218090018", phase0c: "20261218090020", phase0d: "20261218090025",
    phase0e: "20261218090027", "phase0e-restore": "20261218090027", phase1a: "20261218090032",
    "phase1b-baseline": "20261218090032", phase1b: "20261218090037", phase1c: "20261218090043", phase2: "20261218090046",
    phase3: phase4Snapshot ? "20261218090047" : "20261218090046" }[phase];
  return continuation && !continuationBaseline ? files : files.filter(({ version }) => version <= last);
}

function state() {
  const info = JSON.parse(readFileSync(marker, "utf8"));
  if (info.work !== work || !new RegExp(`^plotss-${phase}-[a-f0-9]{12}$`).test(info.id)) {
    throw new Error("The local stack marker does not match this workdir.");
  }
  if (realpathSync(work) !== work || realpathSync(generated) !== generated) {
    throw new Error("The local workdir must be inside this checkout without directory links.");
  }
  return info;
}

function verifyGenerated(info, files) {
  const config = renderConfig(info.id);
  if (readFileSync(join(generated, "config.toml"), "utf8") !== config) throw new Error("Generated config differs from the checked-in template.");
  if (existsSync(join(generated, ".temp", "project-ref")) || existsSync(join(generated, ".temp", "linked-project.json"))) {
    throw new Error("The disposable workdir must not be linked to a hosted project.");
  }
  const names = readdirSync(migrationDir);
  if (names.length !== files.length || files.some((f) => !names.includes(f.name) || readFileSync(join(migrationDir, f.name), "utf8") !== f.sql)) {
    throw new Error("Generated files differ from the source mapping. Prepare a new disposable workdir.");
  }
}

function prepare(files) {
  if (existsSync(marker)) {
    const info = state();
    verifyGenerated(info, files);
    return info;
  }
  const parent = join(root, ".supabase-local");
  if (existsSync(parent) && (lstatSync(parent).isSymbolicLink() || realpathSync(parent) !== parent)) {
    throw new Error("The local stack parent cannot be a filesystem link.");
  }
  if (existsSync(work)) throw new Error("The local workdir already exists without a Plotss marker.");
  mkdirSync(migrationDir, { recursive: true });
  const info = { work, id: `plotss-${phase}-` + randomUUID().replaceAll("-", "").slice(0, 12) };
  const config = renderConfig(info.id);
  writeFileSync(join(generated, "config.toml"), config, { flag: "wx" });
  for (const file of files) writeFileSync(join(migrationDir, file.name), file.sql, { flag: "wx" });
  writeFileSync(marker, JSON.stringify(info, null, 2) + "\n", { flag: "wx" });
  return info;
}

function docker(args, input) {
  return spawnSync("docker", args, { encoding: "utf8", input, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
}

function localDocker() {
  const context = docker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"]);
  const endpoint = (process.env.DOCKER_HOST || context.stdout || "").trim();
  if (context.error?.code === "ENOENT") {
    throw new Error("Docker CLI is missing. Start Docker Desktop for Windows, then run npm run supabase:local -- start.");
  }
  const desktop = process.platform !== "win32" || (!process.env.DOCKER_HOST &&
    /^npipe:\/{4}\.\/pipe\/dockerDesktopLinuxEngine$/.test(endpoint));
  if (!desktop || !/^(npipe:|unix:)\//.test(endpoint) || docker(["info", "--format", "{{.OSType}}"]).stdout?.trim() !== "linux") {
    throw new Error("A running local Docker Linux engine is required. Hosted or remote Docker contexts are unsupported.");
  }
}

function cli(args) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error("Run these commands through npm run supabase:local.");
  const env = { ...process.env };
  delete env.SUPABASE_ACCESS_TOKEN;
  delete env.SUPABASE_DB_PASSWORD;
  const npmArgs = [npm, "exec", "--yes", "--package=supabase@" + cliVersion, "--", "supabase", ...args, "--workdir", work];
  const cliArgs = loopbackOnly && ["start", "db"].includes(args[0])
    ? [join(root, "scripts", "supabase-docker-loopback.mjs"), state().id, ports.join(","), ...npmArgs]
    : npmArgs;
  const result = spawnSync(process.execPath, cliArgs, { cwd: work, encoding: "utf8", env, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0) {
    const status = String(result.stderr).match(/\b(?:HTTP(?: status)?|status (?:code)?)\D{0,5}(\d{3})\b/i)?.[1];
    const binding = loopbackOnly && String(result.stderr).match(/Missing container host configuration|Unrecognized container name|Mismatched project label|Implicit or host networking was rejected|Unexpected published port (?:\d{1,5}|\(dynamic\))/)?.[0];
    throw new Error("Supabase CLI failed during " + args.slice(0, 2).join(" ") +
      (status ? " (HTTP " + status + ")." : ".") + (binding ? " " + binding + "." : "") + " CLI output is suppressed to protect local keys.");
  }
  return result.stdout;
}

function findContainer(info, service) {
  const result = docker(["inspect", "--format",
    '{{.Id}} {{.State.Running}} {{index .Config.Labels "com.supabase.cli.project"}} {{json .NetworkSettings.Ports}}',
    `supabase_${service}_${info.id}`]);
  if (result.status !== 0) return null;
  const match = /^([a-f0-9]{64}) (true|false) ([a-z0-9-]+) (.*)$/.exec(result.stdout.trim());
  if (!match || match[3] !== info.id) throw new Error("Unrecognized local Supabase container identity.");
  return { id: match[1], running: match[2] === "true", ports: JSON.parse(match[4]) };
}

function runningDb(info) {
  const db = findContainer(info, "db");
  if (!db?.running || !matchesPort(db.ports?.["5432/tcp"], dbPort)) {
    throw new Error("The expected disposable database project and port did not match.");
  }
  return db.id;
}

function ownedDb(info) {
  const id = runningDb(info);
  if (id !== info.container) throw new Error("The expected disposable database container ID did not match.");
  return id;
}

function matchesPort(bindings, port) {
  return bindings?.some(({ HostPort }) => HostPort === String(port)) &&
    (!loopbackOnly || bindings.every(({ HostIp, HostPort }) => HostIp === "127.0.0.1" && HostPort === String(port)));
}

function verifyLoopback(info) {
  if (!loopbackOnly) return;
  const listed = docker(["ps", "--filter", "label=com.supabase.cli.project=" + info.id, "--format", "{{.Names}}"]);
  if (listed.status !== 0 || !listed.stdout.trim()) throw new Error("Could not inspect the owned Phase 1B containers.");
  const published = new Set();
  for (const name of listed.stdout.trim().split(/\r?\n/)) {
    const svc = /^supabase_(\w+)_(plotss-(?:phase1(?:b(?:-baseline)?|c)|phase[23])-[a-f0-9]{12})$/.exec(name);
    if (!svc || svc[2] !== info.id) throw new Error("Unexpected container on the Phase 1B stack.");
    const container = findContainer(info, svc[1]);
    for (const bindings of Object.values(container?.ports ?? {})) {
      for (const { HostIp, HostPort } of bindings ?? []) {
        if (HostIp !== "127.0.0.1" || !ports.includes(Number(HostPort))) throw new Error("Docker published a Phase 1B service outside loopback.");
        published.add(HostPort);
      }
    }
  }
  for (const required of [apiPort, dbPort, ports[4]]) {
    if (!published.has(String(required))) throw new Error("A required Phase 1B port is missing.");
  }
  const listening = new Set();
  for (const family of ["tcp", "tcpv6"]) {
    const host = spawnSync("netstat.exe", ["-an", "-p", family], { encoding: "utf8", windowsHide: true });
    if (host.status !== 0) throw new Error("Could not inspect Windows IPv4 and IPv6 listeners.");
    for (const line of host.stdout.split(/\r?\n/)) {
      const [, address, , status] = line.trim().split(/\s+/);
      const port = address?.split(":").at(-1);
      if (status !== "LISTENING" || !published.has(port)) continue;
      if (address !== "127.0.0.1:" + port) throw new Error("Windows has a non-loopback listener for a Phase 1B port.");
      listening.add(port);
    }
  }
  if (listening.size !== published.size) throw new Error("Windows loopback listeners did not match Docker publishing.");
  console.log("Owned Docker and Windows IPv4/IPv6 verified loopback-only ports " + [...listening].sort().join(", ") + ".");
}

function recordDb(info) {
  info.container = runningDb(info);
  const nextMarker = `${marker}.${randomUUID()}.tmp`;
  writeFileSync(nextMarker, JSON.stringify(info, null, 2) + "\n", { flag: "wx" });
  renameSync(nextMarker, marker);
}

function resetDatabase(info, version) {
  ownedDb(info);
  try {
    cli(["db", "reset", "--local", "--no-seed", ...(version ? ["--version", version] : [])]);
  } catch (error) {
    // CLI 2.75 can replace PostgreSQL before reporting a later startup error.
    const replacement = findContainer(info, "db");
    if (replacement?.running && replacement.id !== info.container &&
        replacement.ports?.["5432/tcp"]?.some(({ HostPort }) => HostPort === String(dbPort))) {
      recordDb(info);
      console.log("Recorded the replacement container for the same owned local project.");
    }
    throw error;
  }
  recordDb(info);
  if (loopbackOnly) verifyApi(info);
}

function reset(info, files) {
  resetDatabase(info);
  return verify(info, files);
}

function verifyApi(info) {
  const api = findContainer(info, "kong");
  if (!api?.running || !matchesPort(api.ports?.["8000/tcp"], apiPort)) {
    throw new Error("The expected disposable API project and port did not match.");
  }
  verifyLoopback(info);
}

function localApiKeys() {
  const settings = new Map(cli(["status", "-o", "env"]).split(/\r?\n/)
    .map((line) => /^([A-Z_]+)="?([^"\r\n]+)"?$/.exec(line))
    .filter(Boolean).map((match) => [match[1], match[2]]));
  const publicKey = settings.get("PUBLISHABLE_KEY") ?? settings.get("ANON_KEY");
  const privateKey = settings.get("SECRET_KEY") ?? settings.get("SERVICE_ROLE_KEY");
  if (!publicKey || !privateKey || settings.get("API_URL") !== apiUrl) throw new Error("Local CLI credentials did not match the isolated API endpoint.");
  return { publicKey, privateKey };
}

function psql(info, query) {
  const result = docker(["exec", "-i", ownedDb(info), "psql", "-XqAt", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"], query);
  if (result.status !== 0) throw new Error("Local PostgreSQL validation failed: " + (result.stderr || "").trim());
  return result.stdout.trim().replaceAll("\r\n", "\n");
}

function drainNotices(info) {
  const jobs = psql(info, "select * from plotss_crm.lease_notices(20);").split("\n").filter(Boolean);
  const counts = {};
  for (const job of jobs) {
    if (!/^[0-9a-f-]{36}\|[0-9a-f-]{36}$/.test(job)) throw new Error("The owned worker returned an invalid lease.");
    const [id, lease] = job.split("|");
    const outcome = psql(info, `select plotss_crm.deliver_notice('${id}','${lease}');`);
    counts[outcome] = (counts[outcome] ?? 0) + 1;
  }
  console.log("Local outbox worker outcomes: " + JSON.stringify(counts));
  return counts;
}

async function checkPorts(checkedPorts = ports) {
  for (const port of checkedPorts) {
    await new Promise((resolve, reject) => {
      const socket = createServer();
      socket.once("error", () => reject(new Error("Local port " + port + " is occupied or unavailable.")));
      socket.listen(port, loopbackOnly ? "127.0.0.1" : "0.0.0.0", () => socket.close(resolve));
    });
  }
}

function configureLocalIdentity(info, legacyApi = apiUrl, allowClerk = clerkMode) {
  if (!localClerk) return;
  psql(info, `select plotss_identity.configure_local('${legacyApi}/auth/v1', '${localClerk.issuer}', ${allowClerk});`);
}

function verify(info, files) {
  const history = psql(info, "select version from supabase_migrations.schema_migrations order by version;");
  if (history !== files.map(({ version }) => version).join("\n")) throw new Error("Local migration history differs from the fresh mapping.");
  const catalog = readFileSync(join(sourceDir, "scripts", "phase0a-catalog.sql"), "utf8");
  const schemas = ["--schema=public"];
  if (files.at(-1)?.version >= "20261218090019") schemas.push("--schema=plotss_agency", "--schema=plotss_identity");
  if (files.at(-1)?.version >= "20261218090021") schemas.push("--schema=plotss_journey");
  if (files.at(-1)?.version >= "20261218090049") schemas.push("--schema=plotss_studio");
  if (files.at(-1)?.version >= "20261218090052") schemas.push("--schema=plotss_crm");
  if (files.at(-1)?.version >= "20261218090054") schemas.push("--schema=plotss_ads");
  const result = docker(["exec", ownedDb(info), "pg_dump", "--schema-only", ...schemas, "-U", "postgres", "-d", "postgres"]);
  if (result.status !== 0) throw new Error("Could not inspect the disposable schema.");
  const schema = result.stdout.replace(/^\\(?:un)?restrict .*$/gm, "");
  const digest = createHash("sha256").update(schema).update(psql(info, catalog)).digest("hex");
  console.log(files.length + " migrations applied. Schema, storage and reference fingerprint: " + digest);
  return digest;
}

try {
  const files = renderMigrations();
  if (command === "check") {
    console.log("Checked " + files.length + " unique fresh migration versions and the admin-bootstrap exclusion.");
  } else if (command === "prepare") {
    console.log("Prepared disposable stack " + prepare(files).id + " on ports " + ports.join(", ") + ".");
  } else {
    localDocker();
    const info = command === "start" ? prepare(files) : state();
    if (command === "advance") {
      ownedDb(info);
      verifyApi(info);
      const installed = files.slice(0, readdirSync(migrationDir).length);
      verifyGenerated(info, installed);
      const history = psql(info, "select version from supabase_migrations.schema_migrations order by version;");
      if (history !== files.slice(0, history.split("\n").length).map(({ version }) => version).join("\n")) {
        throw new Error("The applied migration history is not a prefix of the source mapping.");
      }
      for (const file of files.slice(installed.length)) writeFileSync(join(migrationDir, file.name), file.sql, { flag: "wx" });
      verifyGenerated(info, files);
      cli(["migration", "up", "--local"]);
      configureLocalIdentity(info);
      verify(info, files);
    } else {
      verifyGenerated(info, files);
    }
    if (command === "advance") {
      console.log("Applied forward migrations to the owned " + phase + " stack.");
    } else if (command === "start") {
      const existing = findContainer(info, "db");
      if (existing?.running) {
        ownedDb(info);
      } else {
        if (existing && existing.id !== info.container) throw new Error("Unexpected existing database container.");
        await checkPorts();
        cli(["start"]);
        recordDb(info);
      }
      verifyApi(info);
      configureLocalIdentity(info, isPhase2 && files.at(-1)?.version === "20261218090043" ? "http://127.0.0.1:56031"
        : phase === "phase1c" && files.at(-1)?.version === "20261218090037" ? "http://127.0.0.1:55931" : apiUrl);
      console.log(`Verified local project on API port ${apiPort} and DB port ${dbPort}.`);
      verify(info, files);
    } else if (command === "replay") {
      const first = reset(info, files);
      const second = reset(info, files);
      if (first !== second) throw new Error("The two empty replays produced different contracts.");
      configureLocalIdentity(info);
      console.log("Both empty replays produced the same database contract.");
    } else if (command === "verify") {
      verify(info, files);
    } else if (["continuation-seed", "continuation-test", "continuation-enable", "continuation-drain", "continuation-watch"].includes(command)) {
      verify(info, files);
      verifyApi(info);
      if (command === "continuation-drain" || command === "continuation-watch") {
        const limit = command === "continuation-drain" ? "1" : process.env.PLOTSS_CONTINUATION_WORKER_ROUNDS ?? "3";
        if (!/^(?:[1-9]|1[0-9]|20)$/.test(limit)) throw new Error("Choose one to twenty local worker rounds.");
        const totals = {};
        for (let round = 0; round < Number(limit); round++) {
          if (round) {
            await delay(5_000);
            verifyApi(info);
          }
          for (const [outcome, count] of Object.entries(drainNotices(info))) totals[outcome] = (totals[outcome] ?? 0) + count;
        }
        console.log("Completed " + limit + " owned worker rounds: " + JSON.stringify(totals));
      } else if (command === "continuation-enable") {
        psql(info, "update plotss_studio.settings set enabled=true where singleton;");
        if (files.at(-1)?.version >= "20261218090054") psql(info, "update plotss_ads.settings set enabled=true where singleton;");
      } else {
        const fixture = command === "continuation-seed" ? "continuation-seed.sql" : "continuation-test.sql";
        console.log(psql(info, readFileSync(join(sourceDir, "scripts", fixture), "utf8").replaceAll("http://127.0.0.1:55431", apiUrl)));
      }
    } else if (command === "studio-contract") {
      verify(info, files);
      verifyApi(info);
      const fixture = readFileSync(join(sourceDir, "scripts", "phase10-studio-contract.sql"), "utf8").replaceAll("http://127.0.0.1:55431", apiUrl);
      const results = psql(info, fixture).split("\n").filter(line => line === "t");
      if (results.length !== 13 || psql(info, "select to_regnamespace('plotss_studio_contract') is null;") !== "t") {
        throw new Error("Studio contract assertions or transaction rollback could not be verified.");
      }
      console.log("13 Studio SQL assertions passed and the proof schema was rolled back.");
    } else if (command === "test") {
      verify(info, files);
      verifyApi(info);
      if (marketplacePhase) configureLocalIdentity(info);
      const sql = (name) => readFileSync(join(sourceDir, "scripts", name), "utf8").replaceAll("http://127.0.0.1:55431", apiUrl);
      const access = sql("phase0a-access.sql");
      console.log(psql(info, localClerk ? access.replaceAll('"role":"authenticated"}', `"role":"authenticated","iss":"${apiUrl}/auth/v1"}`) : access));
      if (localClerk && clerkMode) {
        console.log(psql(info, sql("phase0b2-identities.sql")));
      }
      if (agencyPhase) {
        console.log(psql(info, sql("phase0c-agency.sql")));
      }
      if (marketplacePhase) console.log(psql(info, sql("phase0d-journeys.sql")));
      if (isPhase0e) console.log(psql(info, sql("phase0e-evidence.sql")));
      if (isPhase1a) console.log(psql(info, sql("phase1a-warehouse.sql")));
      if (isPhase1b) console.log(psql(info, sql("phase1b-land.sql")));
      if (isPhase1c) console.log(psql(info, sql("phase1c-verification.sql")));
      if (isPhase2) console.log(psql(info, sql("phase2-matching.sql")));
    } else if (command === "pilot") {
      verify(info, files);
      verifyApi(info);
      configureLocalIdentity(info);
      const pilot = readFileSync(join(sourceDir, "scripts", "phase4-pilot.sql"), "utf8").replaceAll("http://127.0.0.1:55431", apiUrl);
      console.log(psql(info, pilot));
    } else if (command === "upgrade") {
      ownedDb(info);
      verifyApi(info);
      const previous = isPhase2 ? "20261218090043" : isPhase1c ? "20261218090037" : isPhase1b ? "20261218090032" : isPhase1a ? "20261218090027" : isPhase0e ? "20261218090025" : marketplacePhase ? "20261218090020" : phase === "phase0c" ? "20261218090018" : "20261218090017";
      if (agencyPhase && !clerkMode && !parallelPhase6) throw new Error("Select Clerk mode for the identity upgrade fixture.");
      resetDatabase(info, previous);
      verify(info, files.filter(({ version }) => version <= previous));
      const previousApi = isPhase2 ? "http://127.0.0.1:56031" : isPhase1c ? "http://127.0.0.1:55931" : isPhase1b ? "http://127.0.0.1:55831" : isPhase1a ? "http://127.0.0.1:55731" :
        isPhase0e ? "http://127.0.0.1:55531" : phase === "phase0d" ? "http://127.0.0.1:55431" : apiUrl;
      // The upgrade fixture needs a synthetic link in SQL. The parallel stack has no Clerk provider configured in Auth.
      if (agencyPhase) configureLocalIdentity(info, previousApi, clerkMode || parallelPhase6);
      const fixture = (name) => readFileSync(join(sourceDir, "scripts", name), "utf8").replaceAll("http://127.0.0.1:55431", isPhase1b ? previousApi : apiUrl);
      const script = fixture(isPhase0e ? "phase0e-upgrade.sql" : marketplacePhase ? "phase0d-upgrade.sql" :
        phase === "phase0c" ? "phase0c-upgrade.sql" : "phase0b2-upgrade.sql") + (isPhase1a ? "\n" + fixture("phase1a-upgrade.sql") : "") +
        (isPhase1b ? "\n" + fixture("phase1b-upgrade.sql") : "") + (isPhase1c ? "\n" + fixture("phase1c-upgrade.sql") : "") +
        (isPhase2 ? "\n" + fixture("phase2-upgrade.sql") : "");
      try {
        psql(info, "\\set before_upgrade true\n" + script);
        const { privateKey } = localApiKeys();
        const service = createClient(apiUrl, privateKey, { auth: { persistSession: false } });
        const documents = service.storage.from("listing-docs");
        const key = agencyPhase ? "00000000-0000-4000-8000-000000000202/phase0c-upgrade.pdf"
          : "00000000-0000-4000-8000-000000000081/phase0b2-upgrade.pdf";
        const content = Buffer.from("%PDF-1.4\n% Local upgrade fixture\n%%EOF\n");
        const upload = await documents.upload(key, content, { contentType: "application/pdf", upsert: true });
        if (upload.error) throw new Error("Could not create the local upgrade Storage fixture.");
        cli(["migration", "up", "--local"]);
        verify(info, files);
        configureLocalIdentity(info, apiUrl, clerkMode || parallelPhase6);
        console.log(psql(info, "\\set before_upgrade false\n" + script));
        const stored = await documents.download(key);
        if (!stored.data || !Buffer.from(await stored.data.arrayBuffer()).equals(content)) {
          throw new Error("The private upgrade document was not preserved.");
        }
        console.log("The private document bytes survived the forward migration.");
      } finally {
        if (parallelPhase6) configureLocalIdentity(info, previousApi);
      }
    } else if (command === "backup-fixture" || command === "restore-fixture") {
      const fingerprint = verify(info, files);
      verifyApi(info);
      const { privateKey } = localApiKeys();
      const service = createClient(apiUrl, privateKey, { auth: { persistSession: false } });
      const { rehearseComplaintBackup } = await import("./phase0e-backup.mjs");
      let backupWorkdir;
      if (phase4Snapshot) {
        const source = command === "backup-fixture" ? root : realpathSync(process.env.PLOTSS_LOCAL_PHASE4_BACKUP_SOURCE ?? "");
        if (dirname(source) !== realpathSync(tmpdir()) || !/^plotss-phase4-synthetic-[a-f0-9]{32}$/.test(basename(source)) ||
            (command === "restore-fixture" && source === root)) throw new Error("Restore requires a separate Phase 4 synthetic source.");
        backupWorkdir = join(source, ".supabase-local", phase);
      }
      const recoveryRun = process.env.PLOTSS_CONTINUATION_RECOVERY_RUN;
      const seed = (sql) => psql(info, sql);
      if (recoveryRun) {
        if (!continuation || !phase4Snapshot || (command === "restore-fixture" && !continuationRestore) ||
          (command === "backup-fixture" && continuationRestore) || !/^[a-z0-9-]{1,36}$/.test(recoveryRun)) {
          throw new Error("The scoped recovery drill requires the paired owned continuation projects and a run label.");
        }
        backupWorkdir = join(backupWorkdir, "recovery-" + recoveryRun);
        if (command === "backup-fixture") mkdirSync(backupWorkdir);
        if (realpathSync(backupWorkdir) !== backupWorkdir) throw new Error("The recovery drill must use its owned backup directory.");
        const { rehearseContinuationBackup } = await import("./continuation-backup.mjs");
        await rehearseContinuationBackup({ command, service, fingerprint, backupWorkdir, sql: seed });
      }
      await rehearseComplaintBackup({ command, root, service, fingerprint, backupWorkdir, seed });
    } else if (command === "benchmark") {
      verify(info, files);
      verifyApi(info);
      if (clerkMode) throw new Error("Select the Supabase provider for marketplace benchmarking.");
      configureLocalIdentity(info);
      await checkPorts([appPort]);
      const { publicKey, privateKey } = localApiKeys();
      const { measureMarketplace } = await import("./phase0e-benchmark.mjs");
      await measureMarketplace({ apiUrl, appUrl, publicKey, privateKey });
    } else if (command === "stop") {
      ownedDb(info);
      cli(["stop"]);
      console.log("Stopped the disposable stack.");
    } else {
      verify(info, files);
      verifyApi(info);
      configureLocalIdentity(info);
      const { publicKey, privateKey } = localApiKeys();
      const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: apiUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "", SUPABASE_SERVICE_ROLE_KEY: privateKey, NEXT_PUBLIC_SITE_URL: appUrl,
        NEXT_TELEMETRY_DISABLED: "1", GROQ_API_KEY: "", XAI_API_KEY: "", EMAIL_PROVIDER: "local-stub",
        WHATSAPP_PROVIDER: "local-stub", RESEND_API_KEY: "", ZEPTO_API_KEY: "", ZOHO_CLIENT_ID: "",
        MSG91_API_KEY: "", TWILIO_ACCOUNT_SID: "", E2E_RUN_LIVE: clerkBrowser || supabaseBrowser ? "true" : "false",
        E2E_CONFIRM_NOT_PRODUCTION: "true", E2E_SUPABASE_URL: apiUrl, E2E_SUPABASE_SERVICE_ROLE_KEY: privateKey };
      if ((phase === "phase0e" || isPhase1a) && supabaseBrowser) {
        const inbox = findContainer(info, "inbucket");
        if (!inbox?.running || !inbox.ports?.["8025/tcp"]?.some(({ HostPort }) => HostPort === String(ports[4]))) {
          throw new Error("Phase 0E browser verification requires its owned local inbox.");
        }
        env.E2E_PLOTSS_INBOX = `http://127.0.0.1:${ports[4]}`;
      }
      if (phase4Snapshot) env.E2E_PLOTSS_LISTING_DRAFTS = "1";
      if (clerkMode) Object.assign(env, localClerk.credentials, { PLOTSS_LOCAL_CLERK_ORIGIN: appUrl });
      env.PLOTSS_AGENCY_ROLLBACK = command === "agency-rollback" ? "1" : "0";
      const captureDesign = isPhase3 && supabaseBrowser && /^(before|after)$/.test(env.PLOTSS_PHASE3_CAPTURE ?? "");
      const captureBay04 = continuation && command === "browser" && env.PLOTSS_PHASE7_BAY04_CAPTURE === "1";
      const broadBay04 = captureBay04 && env.PLOTSS_LOCAL_BROWSER_ALL === "1";
      const profileBay04 = continuation && command === "browser" && /^(before|after)$/.test(env.PLOTSS_PHASE7_BAY04_PROFILE ?? "");
      if (captureBay04 && env.PLOTSS_PHASE7_BAY04 !== "1") throw new Error("Enable the Bay 04 preview only on its owned candidate.");
      const captureCorridor = phase4Snapshot && command === "browser" && env.PLOTSS_PHASE5B_CAPTURE === "1";
      const disposalOnly = captureCorridor && continuation && env.PLOTSS_CONTINUATION_MEDIA_ONLY === "1";
      if (captureCorridor) env.NEXT_PUBLIC_PLOTSS_REALISTIC_INSPECTION = "enabled";
      env.PLOTSS_LOCAL_BROWSER_OWN_FIXTURES = !broadBay04 && (captureDesign || captureBay04 || profileBay04 || captureCorridor || recoveryBrowser || ["release-browser", "warehouse-browser", "industrial-browser", "verification-browser", "matching-browser", "journey-browser", "agency-browser", "agency-rollback", "continuation-browser"].includes(command)) ? "1" : "0";
      const buildForBrowser = productionPreview || (supabaseBrowser && (captureCorridor || env.PLOTSS_LOCAL_BROWSER_BUILD === "1" || (isPhase1a && command === "agency-rollback")));
      const appRoot = releaseAppRoot();
      env.PLOTSS_LOCAL_VERIFIED_APP_ROOT = appRoot;
      env.PLOTSS_LOCAL_BROWSER_BUILD = buildForBrowser ? "1" : "0";
      env.PLOTSS_LOCAL_WEB_DEV = buildForBrowser ? "0" : "1";
      env.PLOTSS_CLERK_LOCAL_TURBOPACK = clerkBrowser && (phase === "phase0e" || isPhase1a) ? "1" : "0";
      await checkPorts([appPort]);
      const webDir = buildForBrowser ? "web-build" : env.PLOTSS_CLERK_LOCAL_TURBOPACK === "1" ? "web-clerk-dev" : "web-dev";
      const baselineApp = isPhase3 && basename(appRoot).startsWith("plotss-phase3-baseline-");
      const webPhase = baselineApp ? "phase2" : phase;
      env.PLOTSS_LOCAL_BASELINE_APPLICATION = baselineApp ? "1" : "0";
      const appState = join(appRoot, ".supabase-local");
      const webWork = join(appState, webPhase);
      const tsconfig = join(webWork, `${webDir}-tsconfig.json`);
      if ([appState, webWork, tsconfig, join(webWork, webDir)].some((path) => existsSync(path) && realpathSync(path) !== path)) {
        throw new Error("The local web output cannot use filesystem links.");
      }
      mkdirSync(webWork, { recursive: true });
      writeFileSync(tsconfig, JSON.stringify({
        extends: "../../tsconfig.json",
        include: ["../../next-env.d.ts", "../../src/**/*.ts", "../../src/**/*.tsx", `${webDir}/types/**/*.ts`],
      }));
      if (buildForBrowser) {
        const build = spawnSync(process.execPath, [join(appRoot, "node_modules", "next", "dist", "bin", "next"),
          "build", "--webpack"], { cwd: appRoot, env: { ...env, PLOTSS_LOCAL_DB_PHASE: webPhase }, stdio: "inherit" });
        if (build.status !== 0) throw new Error("The isolated local database browser build failed.");
      }
      if (recoveryBrowser) {
        env.PLOTSS_PHASE31_FAULT_STATE = join(work, "phase31-catalogue-fault.txt");
        writeFileSync(env.PLOTSS_PHASE31_FAULT_STATE, "healthy");
        const fixture = join(root, "e2e", "support", "phase31-catalogue-fault.cjs").replaceAll("\\", "/");
        env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ""} --require="${fixture}"`.trim();
      }
      const playwright = join(root, "node_modules", "@playwright", "test", "cli.js");
      const clerkFilter = command === "clerk-agency" ? ["--grep", "staff invitation"]
        : command === "clerk-agency-continuity" ? ["--grep", "agency continuity"]
        : command === "clerk-continuity" ? ["--grep", "rollback continuity"]
        : env.PLOTSS_LOCAL_CLERK_CASE === "link" ? ["--grep", "link to the existing seller"] : ["--grep-invert", "rollback continuity"];
      const browserSpec = { "continuation-browser": ["phase9-10-continuation.spec.ts", "phase9-organizations.spec.ts", "phase12-crm.spec.ts", "phase13-16-sandboxes.spec.ts", "phase1a-warehouse.spec.ts"], "release-browser": parallelPhase8 ? ["phase0e-release.spec.ts", "phase8-seo.spec.ts"] : ["phase0e-release.spec.ts"],
        "warehouse-browser": ["phase1a-warehouse.spec.ts", "phase0d-journeys.spec.ts"],
        "industrial-browser": ["phase1b-land.spec.ts"], "verification-browser": ["phase1c-verification.spec.ts"],
        "matching-browser": isPhase3 ? ["phase2-matching.spec.ts", "phase3-acceptance.spec.ts"] : ["phase2-matching.spec.ts"],
        "recovery-browser": phase4Snapshot ? ["phase4-startup.spec.ts", "phase31-recovery.spec.ts"] : ["phase31-recovery.spec.ts"],
        "journey-browser": ["phase0d-journeys.spec.ts"], "rollback-browser": ["phase0b2-rollback.spec.ts"],
        "agency-browser": ["phase0c-agency.spec.ts"],
        "agency-rollback": isPhase1a ? ["phase0c-provider.spec.ts", "phase0d-journeys.spec.ts"] : ["phase0c-provider.spec.ts"] }[command];
      const browserProjects = ["warehouse-browser", "industrial-browser"].includes(command) && !env.PLOTSS_LOCAL_BROWSER
        ? ["--project=chromium", "--project=firefox"]
        : [env.PLOTSS_LOCAL_BROWSER === "firefox" ? "--project=firefox" : "--project=chromium"];
      const continuationPattern = env.PLOTSS_CONTINUATION_REOPEN_ONLY === "1" ? "after a separate application start" :
        env.PLOTSS_CONTINUATION_CRM_ONLY === "1" ? "agency pipeline persists" : null;
      const continuationFilter = command === "continuation-browser" && continuationPattern ? ["--grep", continuationPattern] : [];
      const inspectionFilter = disposalOnly ? ["--grep", "twenty inspection cycles"] : [];
      const bay04Specs = broadBay04 ? [] : ["phase7-bay04.spec.ts", "phase12-crm.spec.ts", "phase9-10-continuation.spec.ts", "phase3-visual.spec.ts"];
      const args = clerkBrowser
        ? [playwright, "test", "--config", "playwright.clerk-local.config.ts", ...clerkFilter]
        : supabaseBrowser
          ? [playwright, "test", ...(profileBay04 ? ["phase7-bay04-performance.spec.ts"] : captureBay04 ? bay04Specs : captureCorridor ? ["phase5b-corridor.spec.ts"] : captureDesign ? ["phase3-visual.spec.ts"] : browserSpec ?? (env.PLOTSS_LOCAL_BROWSER_ALL === "1" ? [] : ["phase0a-database.spec.ts"])), ...browserProjects, ...continuationFilter, ...inspectionFilter]
          : [join(appRoot, "node_modules", "next", "dist", "bin", "next"),
            ...(productionPreview ? ["start"] : ["dev", "--webpack"]), "--hostname", appHost, "--port", String(appPort)];
      if (productionPreview) console.log(`Verified local ${env.PLOTSS_PHASE7_BAY04 === "1" ? "Bay 04" : "Phase 4"} preview at ${appUrl} with Supabase Auth.`);
      const restoreCaptureTheme = captureDesign && env.PLOTSS_PHASE3_CAPTURE === "after";
      const previousTheme = restoreCaptureTheme
        ? psql(info, "select encode(convert_to(to_jsonb(s)::text, 'UTF8'), 'hex') from public.site_settings s where key = 'theme';")
        : "";
      if (!/^(?:[0-9a-f]{2})*$/.test(previousTheme)) throw new Error("Could not snapshot the local visual fixture theme.");
      try {
        const app = spawnSync(process.execPath, args, { cwd: productionPreview ? appRoot : root, env, stdio: "inherit" });
        process.exitCode = app.status ?? 1;
      } finally {
        if (restoreCaptureTheme) {
          // Use the owned PostgreSQL connection for fixture cleanup. App roles do not have theme DELETE permission.
          psql(info, previousTheme
            ? `insert into public.site_settings (key, value, updated_at)
               select key, value, updated_at
               from jsonb_populate_record(null::public.site_settings, convert_from(decode('${previousTheme}', 'hex'), 'UTF8')::jsonb)
               where key = 'theme'
               on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;`
            : "delete from public.site_settings where key = 'theme';");
        }
      }
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
