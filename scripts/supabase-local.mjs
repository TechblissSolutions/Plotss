import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { clerkCredentialNames, getClerkCheckConfig } from "./clerk-check/config.mjs";
import { createClient } from "@supabase/supabase-js";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const sourceDir = join(root, "supabase");
const phase = process.env.PLOTSS_LOCAL_DB_PHASE ?? "phase0a";
if (!["phase0a", "phase0b2", "phase0c", "phase0d", "phase0e", "phase0e-restore"].includes(phase)) throw new Error("Choose a supported disposable phase.");
const work = join(root, ".supabase-local", phase);
const generated = join(work, "supabase");
const migrationDir = join(generated, "migrations");
const marker = join(work, "plotss-local.json");
const cliVersion = "2.75.0";
const isPhase0e = phase === "phase0e" || phase === "phase0e-restore";
const marketplacePhase = phase === "phase0d" || isPhase0e;
const agencyPhase = phase === "phase0c" || marketplacePhase;
const offset = { phase0d: 100, phase0e: 200, "phase0e-restore": 300 }[phase] ?? 0;
const ports = [55430, 55431, 55432, 55433, 55434, 55437].map((port) => port + offset);
const [, apiPort, dbPort] = ports;
const appPort = { phase0d: 43223, phase0e: 43226, "phase0e-restore": 43228 }[phase] ?? 43220;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const command = process.argv[2] ?? "check";
const clerkMode = process.env.PLOTSS_AUTH_PROVIDER === "clerk";
if (clerkMode && phase === "phase0a") throw new Error("Clerk requires an owned identity-enabled database.");
const appHost = clerkMode || (phase !== "phase0a" && command === "dev") ? "localhost" : "127.0.0.1";
const appUrl = `http://${appHost}:${appPort}`;
if (process.argv.length > 3 || !["check", "prepare", "start", "advance", "replay", "upgrade", "verify", "test", "browser", "release-browser", "journey-browser", "agency-browser", "agency-rollback", "clerk-agency", "clerk-agency-continuity", "clerk-browser", "rollback-browser", "clerk-continuity", "backup-fixture", "restore-fixture", "benchmark", "dev", "stop"].includes(command)) {
  throw new Error("Choose a supported local stack or verification command without extra arguments.");
}
if (["advance", "agency-browser", "agency-rollback", "clerk-agency", "clerk-agency-continuity"].includes(command) && !agencyPhase) throw new Error("Select an owned agency project.");
if (command === "journey-browser" && !marketplacePhase) throw new Error("Select an owned marketplace project.");
if (command === "release-browser" && phase !== "phase0e") throw new Error("Select the owned Phase 0E project.");
if ((command === "backup-fixture" && phase !== "phase0e") || (["restore-fixture", "benchmark"].includes(command) && phase !== "phase0e-restore")) {
  throw new Error("Select the dedicated Phase 0E source or restore project for the corresponding fixture command.");
}
if (command === "upgrade" && phase === "phase0a") throw new Error("The upgrade rehearsal requires an owned Phase 0B.2 or 0C project.");
const clerkBrowser = ["clerk-browser", "clerk-continuity", "clerk-agency", "clerk-agency-continuity"].includes(command);
const supabaseBrowser = ["browser", "release-browser", "journey-browser", "rollback-browser", "agency-browser", "agency-rollback"].includes(command);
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
  if (phase !== "phase0e" || (!supabaseBrowser && !clerkBrowser) ||
      dirname(dir) !== realpathSync(tmpdir()) || !basename(dir).startsWith("plotss-phase0e-final-") ||
      !existsSync(join(dir, "candidate-files.txt")) || !existsSync(join(dir, "node_modules", "next", "package.json")) ||
      [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local", ".git"].some((name) => existsSync(join(dir, name)))) {
    throw new Error("Release browser checks require the isolated Phase 0E snapshot.");
  }
  return dir;
}

const localClerk = phase === "phase0a" ? null : readLocalClerk();

function renderConfig(id) {
  let base = readFileSync(join(sourceDir, "local-config.toml"), "utf8").replace("__PLOTSS_LOCAL_ID__", id);
  if (offset) base = base.replace(/\b5543[0-7]\b/g, (port) => String(Number(port) + offset)).replaceAll("43220", String(appPort));
  if (!localClerk) return base;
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
    phase0e: "20261218090027", "phase0e-restore": "20261218090027" }[phase];
  return files.filter(({ version }) => version <= last);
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
  const result = spawnSync(process.execPath, [npm, "exec", "--yes", "--package=supabase@" + cliVersion,
    "--", "supabase", ...args, "--workdir", work], { cwd: work, encoding: "utf8", env, maxBuffer: 16 * 1024 * 1024 });
  if (result.status !== 0) throw new Error("Supabase CLI failed during " + args.slice(0, 2).join(" ") + ". CLI output is suppressed to protect local keys.");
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
  if (!db?.running || !db.ports?.["5432/tcp"]?.some(({ HostPort }) => HostPort === String(dbPort))) {
    throw new Error("The expected disposable database project and port did not match.");
  }
  return db.id;
}

function ownedDb(info) {
  const id = runningDb(info);
  if (id !== info.container) throw new Error("The expected disposable database container ID did not match.");
  return id;
}

function recordDb(info) {
  info.container = runningDb(info);
  const nextMarker = `${marker}.${randomUUID()}.tmp`;
  writeFileSync(nextMarker, JSON.stringify(info, null, 2) + "\n", { flag: "wx" });
  renameSync(nextMarker, marker);
}

function reset(info, files) {
  ownedDb(info);
  cli(["db", "reset", "--local", "--no-seed"]);
  // CLI 2.75 replaces the PostgreSQL 17 container during a local reset.
  recordDb(info);
  return verify(info, files);
}

function verifyApi(info) {
  const api = findContainer(info, "kong");
  if (!api?.running || !api.ports?.["8000/tcp"]?.some(({ HostPort }) => HostPort === String(apiPort))) {
    throw new Error("The expected disposable API project and port did not match.");
  }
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

async function checkPorts(checkedPorts = ports) {
  for (const port of checkedPorts) {
    await new Promise((resolve, reject) => {
      const socket = createServer();
      socket.once("error", () => reject(new Error("Local port " + port + " is occupied or unavailable.")));
      socket.listen(port, "0.0.0.0", () => socket.close(resolve));
    });
  }
}

function configureLocalIdentity(info, legacyApi = apiUrl) {
  if (!localClerk) return;
  psql(info, `select plotss_identity.configure_local('${legacyApi}/auth/v1', '${localClerk.issuer}', ${clerkMode});`);
}

function verify(info, files) {
  const history = psql(info, "select version from supabase_migrations.schema_migrations order by version;");
  if (history !== files.map(({ version }) => version).join("\n")) throw new Error("Local migration history differs from the fresh mapping.");
  const catalog = readFileSync(join(sourceDir, "scripts", "phase0a-catalog.sql"), "utf8");
  const schemas = ["--schema=public"];
  if (files.at(-1)?.version >= "20261218090019") schemas.push("--schema=plotss_agency", "--schema=plotss_identity");
  if (files.at(-1)?.version >= "20261218090021") schemas.push("--schema=plotss_journey");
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
      configureLocalIdentity(info);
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
    } else if (command === "upgrade") {
      ownedDb(info);
      verifyApi(info);
      const previous = isPhase0e ? "20261218090025" : marketplacePhase ? "20261218090020" : phase === "phase0c" ? "20261218090018" : "20261218090017";
      if (agencyPhase && !clerkMode) throw new Error("Select Clerk mode for the identity upgrade fixture.");
      cli(["db", "reset", "--local", "--no-seed", "--version", previous]);
      recordDb(info);
      verify(info, files.filter(({ version }) => version <= previous));
      if (agencyPhase) configureLocalIdentity(info, isPhase0e ? "http://127.0.0.1:55531" : phase === "phase0d" ? "http://127.0.0.1:55431" : apiUrl);
      const script = readFileSync(join(sourceDir, "scripts", isPhase0e ? "phase0e-upgrade.sql" : marketplacePhase ? "phase0d-upgrade.sql" :
        phase === "phase0c" ? "phase0c-upgrade.sql" : "phase0b2-upgrade.sql"), "utf8").replaceAll("http://127.0.0.1:55431", apiUrl);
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
      configureLocalIdentity(info);
      console.log(psql(info, "\\set before_upgrade false\n" + script));
      const stored = await documents.download(key);
      if (!stored.data || !Buffer.from(await stored.data.arrayBuffer()).equals(content)) {
        throw new Error("The private upgrade document was not preserved.");
      }
      console.log("The private document bytes survived the forward migration.");
    } else if (command === "backup-fixture" || command === "restore-fixture") {
      const fingerprint = verify(info, files);
      verifyApi(info);
      const { privateKey } = localApiKeys();
      const service = createClient(apiUrl, privateKey, { auth: { persistSession: false } });
      const { rehearseComplaintBackup } = await import("./phase0e-backup.mjs");
      await rehearseComplaintBackup({ command, root, service, fingerprint, seed: (sql) => psql(info, sql) });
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
      if (phase === "phase0e" && supabaseBrowser) {
        const inbox = findContainer(info, "inbucket");
        if (!inbox?.running || !inbox.ports?.["8025/tcp"]?.some(({ HostPort }) => HostPort === "55634")) {
          throw new Error("Phase 0E browser verification requires its owned local inbox.");
        }
        env.E2E_PLOTSS_INBOX = "http://127.0.0.1:55634";
      }
      if (clerkMode) Object.assign(env, localClerk.credentials, { PLOTSS_LOCAL_CLERK_ORIGIN: appUrl });
      env.PLOTSS_AGENCY_ROLLBACK = command === "agency-rollback" ? "1" : "0";
      env.PLOTSS_LOCAL_BROWSER_OWN_FIXTURES = ["release-browser", "journey-browser", "agency-browser", "agency-rollback"].includes(command) ? "1" : "0";
      const buildForBrowser = supabaseBrowser && env.PLOTSS_LOCAL_BROWSER_BUILD === "1";
      const appRoot = releaseAppRoot();
      env.PLOTSS_LOCAL_VERIFIED_APP_ROOT = appRoot;
      env.PLOTSS_LOCAL_BROWSER_BUILD = buildForBrowser ? "1" : "0";
      env.PLOTSS_LOCAL_WEB_DEV = buildForBrowser ? "0" : "1";
      env.PLOTSS_CLERK_LOCAL_TURBOPACK = clerkBrowser && phase === "phase0e" ? "1" : "0";
      await checkPorts([appPort]);
      const webDir = buildForBrowser ? "web-build" : env.PLOTSS_CLERK_LOCAL_TURBOPACK === "1" ? "web-clerk-dev" : "web-dev";
      const appState = join(appRoot, ".supabase-local");
      const webWork = join(appState, phase);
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
          "build", "--webpack"], { cwd: appRoot, env, stdio: "inherit" });
        if (build.status !== 0) throw new Error("The isolated local database browser build failed.");
      }
      const playwright = join(root, "node_modules", "@playwright", "test", "cli.js");
      const clerkFilter = command === "clerk-agency" ? ["--grep", "staff invitation"]
        : command === "clerk-agency-continuity" ? ["--grep", "agency continuity"]
        : command === "clerk-continuity" ? ["--grep", "rollback continuity"]
        : env.PLOTSS_LOCAL_CLERK_CASE === "link" ? ["--grep", "link to the existing seller"] : ["--grep-invert", "rollback continuity"];
      const browserSpec = { "release-browser": "phase0e-release.spec.ts", "journey-browser": "phase0d-journeys.spec.ts", "rollback-browser": "phase0b2-rollback.spec.ts", "agency-browser": "phase0c-agency.spec.ts", "agency-rollback": "phase0c-provider.spec.ts" }[command];
      const args = clerkBrowser
        ? [playwright, "test", "--config", "playwright.clerk-local.config.ts", ...clerkFilter]
        : supabaseBrowser
        ? [playwright, "test", ...(browserSpec ? [browserSpec] : env.PLOTSS_LOCAL_BROWSER_ALL === "1" ? [] : ["phase0a-database.spec.ts"]),
          env.PLOTSS_LOCAL_BROWSER === "firefox" ? "--project=firefox" : "--project=chromium"]
        : [join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "--webpack", "--hostname", appHost, "--port", String(appPort)];
      const app = spawnSync(process.execPath, args, { cwd: root, env, stdio: "inherit" });
      process.exitCode = app.status ?? 1;
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
