import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const executable = (dir) => join(dir, "node_modules", "next", "dist", "bin", "next");

function snapshot(name) {
  const path = realpathSync(process.env[`PLOTSS_BENCH_${name.toUpperCase()}`] ?? "");
  if (dirname(path) !== realpathSync(tmpdir()) || !basename(path).startsWith(`plotss-phase0e-${name}-`) ||
      !existsSync(join(path, "candidate-files.txt")) || [".env", ".env.local", ".git"].some((file) => existsSync(join(path, file))) ||
      !realpathSync(executable(path)).startsWith(`${path}${process.platform === "win32" ? "\\" : "/"}`)) {
    throw new Error("Benchmark requires reviewed, credential-free sibling snapshots outside the workspace.");
  }
  return path;
}

function checked(result, failure) {
  if (result.error) throw new Error(failure);
  return result.data;
}

const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

export async function measureMarketplace({ apiUrl, appUrl, publicKey, privateKey }) {
  const dirs = [snapshot("baseline"), snapshot("final")];
  if (apiUrl !== "http://127.0.0.1:55731" || appUrl !== "http://127.0.0.1:43228") throw new Error("Benchmark requires the isolated restore ports.");
  const service = createClient(apiUrl, privateKey, { auth: { persistSession: false } });
  const env = { ...process.env, PLOTSS_AUTH_PROVIDER: "supabase", PLOTSS_LOCAL_BROWSER_BUILD: "0", PLOTSS_LOCAL_WEB_DEV: "0",
    NEXT_PUBLIC_SUPABASE_URL: apiUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    SUPABASE_SERVICE_ROLE_KEY: privateKey, NEXT_PUBLIC_SITE_URL: appUrl, NEXT_TELEMETRY_DISABLED: "1", GROQ_API_KEY: "", XAI_API_KEY: "",
    EMAIL_PROVIDER: "local-stub", WHATSAPP_PROVIDER: "local-stub" };
  for (const dir of dirs) {
    const build = spawnSync(process.execPath, [executable(dir), "build", "--webpack"], { cwd: dir, env, stdio: "inherit" });
    if (build.status !== 0) throw new Error("The benchmark production build failed.");
  }

  const prefix = `phase0e-bench-${randomUUID()}`;
  const email = `${prefix}@example.invalid`;
  const password = `LocalFixture-${randomUUID()}`;
  const owner = checked(await service.auth.admin.createUser({ email, password, email_confirm: true }), "Could not seed benchmark owner.").user.id;
  const ids = Array.from({ length: 300 }, () => randomUUID());
  const routeNames = ["/", "/search", `/listing/${prefix}-1`, "/blog", "/dashboard/buyer"];
  try {
    const cookies = new Map();
    const client = createServerClient(apiUrl, publicKey, {
      cookies: { getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        setAll: (changed) => { for (const { name, value } of changed) cookies.set(name, value); } },
    });
    checked(await client.auth.signInWithPassword({ email, password }), "Could not authenticate the benchmark buyer.");
    const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const city = checked(await service.from("cities").select("id").eq("slug", "ghaziabad").single(), "Missing benchmark city reference.");
    const category = checked(await service.from("categories").select("id").eq("slug", "industrial").single(), "Missing benchmark category reference.");
    const rows = ids.map((id, index) => ({ id, slug: `${prefix}-${index + 1}`, title: `Synthetic benchmark listing ${index + 1}`,
      price: 48_000_000, area_value: 2, area_unit: "acre", owner_id: owner, city_id: city.id, category_id: category.id,
      listing_type: "sale", status: index < 30 ? "live" : "draft" }));
    checked(await service.from("properties").insert(rows), "Could not create the benchmark catalogue.");
    for (const size of [30, 300]) {
      if (size === 300) for (let start = 30; start < ids.length; start += 50) {
        checked(await service.from("properties").update({ status: "live" }).in("id", ids.slice(start, start + 50)), "Could not expand the benchmark catalogue.");
      }
      const inventory = await service.rpc("marketplace_listings", {}, { get: true, count: "exact" }).select("id", { head: true });
      if (inventory.error || inventory.count !== size) throw new Error("The benchmark needs an otherwise empty public catalogue.");
      for (const [index, dir] of dirs.entries()) {
        const app = spawn(process.execPath, [executable(dir), "start", "--hostname", "127.0.0.1", "--port", "43228"], { cwd: dir, env, stdio: ["ignore", "pipe", "inherit"] });
        const exited = new Promise((resolve) => app.once("exit", resolve));
        try {
          await Promise.race([new Promise((resolve) => app.stdout.on("data", (chunk) => {
            if (String(chunk).includes("Ready in")) resolve();
          })), exited.then(() => { throw new Error("Benchmark server exited during startup."); }), setTimeout(20_000, false).then((ready) => {
            if (!ready) throw new Error("Benchmark server did not become ready.");
          })]);
          for (const route of routeNames) {
            const samples = [];
            const headers = route.startsWith("/dashboard") ? { cookie } : undefined;
            for (let sample = 0; sample < 6; sample += 1) {
              const now = performance.now();
              const response = await fetch(`${appUrl}${route}`, { headers, redirect: "error", signal: AbortSignal.timeout(15_000) });
              const ttfb = Math.round(performance.now() - now);
              const html = await response.text();
              const marker = route.startsWith("/listing/") ? 'id="property-detail-page"' : "<main";
              if (!response.ok || !html.includes(marker)) throw new Error(`Could not measure a valid benchmark document for ${route.replace(prefix, "fixture")} (HTTP ${response.status}).`);
              const seen = new Set(html.match(new RegExp(`${prefix}-\\d+`, "g")) ?? []).size;
              samples.push({ ttfb, bytes: Buffer.byteLength(html), seen });
            }
            const [cold, ...warm] = samples;
            const timings = warm.map(({ ttfb }) => ttfb);
            console.log(JSON.stringify({ version: index ? "candidate" : "phase0d", size, route: route.replace(prefix, "fixture"),
              htmlBytes: median(warm.map(({ bytes }) => bytes)), serializedFixtureSlugs: cold.seen, coldTtfbMs: cold.ttfb,
              warmTtfbMs: median(timings), warmTtfbRangeMs: [Math.min(...timings), Math.max(...timings)], warmSamples: warm.length }));
          }
        } finally {
          app.kill();
          await exited;
        }
      }
    }
  } finally {
    for (let start = 0; start < ids.length; start += 50) {
      checked(await service.from("properties").delete().in("id", ids.slice(start, start + 50)).eq("owner_id", owner), "Could not remove the benchmark listings.");
    }
    checked(await service.auth.admin.deleteUser(owner), "Could not remove the benchmark fixture owner.");
  }
}
