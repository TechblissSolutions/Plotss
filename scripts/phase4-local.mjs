import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { clerkCredentialNames } from "./clerk-check/config.mjs";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const tmp = realpathSync(tmpdir());
const [command, path, ...extra] = process.argv.slice(2);
const roots = new Set([
  ".npmrc", "AGENTS.md", "README.md", "package.json", "package-lock.json", "next.config.ts", "next-env.d.ts", "tsconfig.json",
  "postcss.config.mjs", "eslint.config.mjs", "vitest.config.ts", "playwright.config.ts", "playwright.clerk-local.config.ts",
  "supabase/fresh-migrations.json", "supabase/local-config.toml", "supabase/local-clerk-config.toml",
]);
const trees = /^(src|public|content|tests|e2e|scripts|supabase\/migrations|supabase\/scripts)\//;
const snapshotName = /^plotss-phase4-synthetic-[a-f0-9]{32}$/;
const privateNames = [".git", ".env", ".env.local", ".env.production", ".env.production.local", ".env.development", ".env.development.local"];
const digest = (data) => createHash("sha256").update(data).digest("hex");

if (extra.length || (command === "snapshot" ? path : !path)) throw new Error("Choose snapshot or supply an owned Phase 4 snapshot path.");

if (command === "snapshot") {
  const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" });
  const files = [...new Set([...tracked.split("\0"), ...roots])].filter((file) =>
    (roots.has(file) || trees.test(file)) && !file.split("/").some((part) => part === ".." || (part.startsWith(".") && part !== ".npmrc")) &&
    existsSync(join(root, file)) && lstatSync(join(root, file)).isFile() && realpathSync(join(root, file)) === resolve(root, file),
  ).sort();
  const optional = new Set([".npmrc", "next-env.d.ts"]);
  const missing = [...roots].filter((file) => !optional.has(file) && !files.includes(file));
  if (files.length < 100 || missing.length) {
    throw new Error("The candidate snapshot is missing required local source" + (missing.length ? ": " + missing.join(", ") : "."));
  }
  const target = join(tmp, `plotss-phase4-synthetic-${randomUUID().replaceAll("-", "")}`);
  mkdirSync(target);
  const manifest = files.map((file) => {
    const destination = join(target, file);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(root, file), destination);
    return digest(readFileSync(destination)) + "  " + file;
  }).join("\n") + "\n";
  writeFileSync(join(target, "candidate-files.txt"), manifest, { flag: "wx" });
  console.log(target);
  console.log(`Snapshot contains ${files.length} files. SHA-256 ${digest(manifest)}`);
} else {
  if (!["check", "start", "advance", "verify", "replay", "upgrade", "test", "studio-contract", "pilot", "benchmark", "browser", "recovery-browser",
    "warehouse-browser", "industrial-browser", "clerk-agency", "agency-rollback", "clerk-agency-continuity",
    "backup-fixture", "restore-fixture", "dev", "preview", "stop", "continuation-seed", "continuation-test", "continuation-enable", "continuation-drain", "continuation-watch"].includes(command)) throw new Error("Unsupported Phase 4 command.");
  const target = realpathSync(path);
  if (dirname(target) !== tmp || !snapshotName.test(basename(target)) ||
      !existsSync(join(target, "candidate-files.txt")) || privateNames.some((file) => existsSync(join(target, file)))) {
    throw new Error("Use a credential-free Phase 4 snapshot under the system temporary directory.");
  }
  const parallel = process.env.PLOTSS_PHASE6_LOCAL === "1" || process.env.PLOTSS_PHASE8_LOCAL === "1";
  if (parallel && process.env.PLOTSS_AUTH_PROVIDER === "clerk") throw new Error("The parallel stack uses Supabase Auth only.");
  const config = Object.assign({}, ...(parallel ? [] : [".env", ".env.local"]).filter((file) => existsSync(join(root, file)))
    .map((file) => parseEnv(readFileSync(join(root, file), "utf8"))));
  const credentials = Object.fromEntries((parallel ? [] : [...clerkCredentialNames, "PLOTSS_CLERK_TEST_EMAIL"])
    .map((name) => [name, process.env[name] ?? config[name]]).filter(([, value]) => value));
  const env = { ...process.env, ...credentials };
  if (parallel) {
    for (const name of [...clerkCredentialNames, "PLOTSS_CLERK_TEST_EMAIL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) delete env[name];
  }
  const npm = process.env.npm_execpath || join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  const result = spawnSync(process.execPath, [npm, "run", "supabase:local", "--", command], {
    cwd: target, stdio: "inherit", env: { ...env, PLOTSS_LOCAL_DB_PHASE: "phase3",
      PLOTSS_AUTH_PROVIDER: process.env.PLOTSS_AUTH_PROVIDER || "supabase", PLOTSS_LOCAL_RELEASE_SNAPSHOT: "",
      PLOTSS_LOCAL_SKIP_REMOTE_FONTS: "1" },
  });
  if (result.error) throw new Error("Could not run npm in the Phase 4 snapshot.");
  process.exitCode = result.status ?? 1;
}
