import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import {
  clerkCheckHost, clerkCheckOrigin, clerkCheckPath, clerkCheckPort, clerkCredentialNames,
  getClerkCheckConfig, isSyntheticClerkEmail,
} from "./clerk-check/config.mjs";

const rootUrl = new URL("../", import.meta.url);
const root = fileURLToPath(rootUrl);
const mode = process.argv[2] ?? "serve";
if (process.argv.length > 3 || !["serve", "test"].includes(mode)) {
  console.error("Use npm run clerk:check or npm run clerk:check:test.");
  process.exit(1);
}

// Keep hosted Supabase, messaging, and SDK override variables out of the child process.
const platformNames = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|SYSTEMDRIVE|COMSPEC|TEMP|TMP|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PLAYWRIGHT_BROWSERS_PATH)$/i;
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => platformNames.test(name)));
env.NODE_ENV = "development";
env.NEXT_TELEMETRY_DISABLED = "1";
env.PLOTSS_CLERK_DEV_CHECK = process.env.PLOTSS_CLERK_DEV_CHECK ?? "";

try {
  const files = [".env.local", ".env"].map((name) => {
    const file = new URL(name, rootUrl);
    return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  });
  for (const name of [...clerkCredentialNames, "PLOTSS_CLERK_TEST_EMAIL"]) {
    const value = process.env[name] ?? files[0][name] ?? files[1][name];
    if (value !== undefined) env[name] = value;
  }
} catch {
  console.error("Could not read local Clerk configuration.");
  process.exit(1);
}

const missing = clerkCredentialNames.filter((name) => !env[name]);
if (mode === "test") {
  if (env.PLOTSS_CLERK_DEV_CHECK !== "1" || !getClerkCheckConfig(env) || !isSyntheticClerkEmail(env.PLOTSS_CLERK_TEST_EMAIL)) {
    if (!env.PLOTSS_CLERK_TEST_EMAIL) missing.push("PLOTSS_CLERK_TEST_EMAIL");
    if (missing.length) console.error(`Missing local configuration: ${missing.join(", ")}`);
    console.error("Real Clerk test not run. Enable the check and configure one matching development instance and an existing +clerk_test email.");
    process.exit(1);
  }
  const playwright = fileURLToPath(new URL("node_modules/@playwright/test/cli.js", rootUrl));
  const harness = fileURLToPath(new URL("scripts/clerk-check/", rootUrl));
  const test = spawnSync(process.execPath, [playwright, "test", "--config", "playwright.config.ts"], {
    cwd: harness, env, stdio: "inherit", windowsHide: true,
  });
  process.exit(test.status ?? 1);
}

console.log(`Plotss Clerk check: ${clerkCheckOrigin}${clerkCheckPath}`);
if (env.PLOTSS_CLERK_DEV_CHECK !== "1") console.log("Disabled. Set PLOTSS_CLERK_DEV_CHECK=1 in this PowerShell process to opt in.");
if (missing.length) console.log(`Missing local configuration: ${missing.join(", ")}`);

const server = spawnSync(process.execPath, [
  "node_modules/next/dist/bin/next", "dev", "scripts/clerk-check", "--webpack", "--hostname", clerkCheckHost, "--port", clerkCheckPort,
], { cwd: root, env, stdio: ["inherit", "ignore", "ignore"], windowsHide: true });
if (server.status && server.status !== 0) console.error("Clerk check server stopped with an error. Confirm port 43221 is free.");
process.exit(server.status ?? (server.signal === "SIGINT" ? 0 : 1));
