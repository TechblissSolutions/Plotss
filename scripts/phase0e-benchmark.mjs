import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { chromium, expect } from "@playwright/test";

const executable = (dir) => join(dir, "node_modules", "next", "dist", "bin", "next");

function snapshot(name, phase) {
  const path = realpathSync(process.env[`PLOTSS_BENCH_${name.toUpperCase()}`] ?? "");
  const phase4 = phase === "phase3" && name === "final" && /^plotss-phase4-synthetic-[a-f0-9]{32}$/.test(basename(path));
  if (dirname(path) !== realpathSync(tmpdir()) || (!phase4 && !basename(path).startsWith(`plotss-${phase}-${name}-`)) ||
      !existsSync(join(path, "candidate-files.txt")) || [".env", ".env.local", ".env.production", ".env.production.local", ".git"].some((file) => existsSync(join(path, file))) ||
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

async function measureScopedCounts(service, size) {
  const [cities, categories] = await Promise.all([
    service.from("cities").select("id").eq("active", true).order("name").limit(8),
    service.from("categories").select("id").in("slug", ["industrial", "warehousing", "commercial", "residential"]),
  ]);
  const filters = [
    ...checked(cities, "Could not resolve count cities.").map(({ id }) => ["city_id", id]),
    ...checked(categories, "Could not resolve count categories.").map(({ id }) => ["category_id", id]),
  ];
  const samples = [];
  let zeroScopes = 0;
  for (let n = 0; n < 6; n++) {
    const start = performance.now();
    const responses = await Promise.all(filters.map(([key, id]) => service.rpc("marketplace_listings", {}, { get: true, count: "exact" })
      .select("id").eq(key, id).limit(1)));
    if (responses.some(({ count, data, error }) => error || !Number.isSafeInteger(count) || count < 0 || !data || data.length > 1)) {
      throw new Error("A scoped homepage count violated its bounded exact-count contract.");
    }
    zeroScopes = responses.filter(({ count }) => count === 0).length;
    samples.push(Math.round(performance.now() - start));
  }
  console.log(JSON.stringify({ route: "home scoped counts", size, queriesPerSample: filters.length, zeroScopes, samples }));
}

async function measureMatching({ browser, client, appUrl, apiUrl, cookies, rows, size, version = "phase2" }) {
  const draft = { kind: "land", deal: "sale", cities: ["ghaziabad"], localities: [],
    criteria: { approach: { value: "9", unit: "m", priority: "preferred" } } };
  const title = `Benchmark matched plots ${size} ${version}`;
  const requirement = checked(await client.rpc("marketplace_change_match_requirement", {
    target: null, expected: null, operation: "save", title, criteria: draft,
  }), "Could not save the synthetic benchmark requirement.");
  const expected = rows.slice(0, size).filter((row) => row.listing_type === "sale");
  const seen = new Set();
  let pageTwo = 0;
  const pages = Math.ceil(expected.length / 24);
  for (let current = 1; current <= pages; current++) {
    const page = checked(await client.rpc("marketplace_property_matches", { requirement, page: current }), "Could not page matching results.");
    if (page.page !== current || page.counts.meets !== expected.length || page.listings.length > 24 ||
      (current === 1 && page.listings[0]?.id !== rows[26].id)) throw new Error("Matching order or page count differs from the fixture.");
    for (const listing of page.listings) {
      if (seen.has(listing.id)) throw new Error("An equal-rank listing repeated across matching pages.");
      seen.add(listing.id);
    }
    if (current === 2) pageTwo = page.listings.length;
  }
  if (expected.some(({ id }) => !seen.has(id))) throw new Error("The full matching catalogue did not survive pagination.");
  const viewport = checked(await client.rpc("marketplace_property_matches", {
    requirement, viewport: { south: 28, north: 30, west: 76, east: 79 },
  }), "Could not read the matching map viewport.");
  if (viewport.counts.meets !== expected.length || viewport.viewportTotal !== expected.length) throw new Error("Matching map and list counts differ.");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies([...cookies].map(([name, value]) => ({ name, value, url: appUrl })));
    await context.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
    await context.route("**/*", (route) => [appUrl, apiUrl].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
    const page = await context.newPage();
    const shellStart = performance.now();
    const shell = await page.goto(`${appUrl}/match`, { waitUntil: "domcontentloaded" });
    if (!shell?.ok()) throw new Error("Matching browser benchmark could not load its initial document.");
    const shellBytes = (await shell.body()).length;
    const pick = page.getByRole("button", { name: title, exact: true });
    const matchingAction = (request) => request.url() === `${appUrl}/match` && request.method() === "POST" &&
      !!request.headers()["next-action"] && request.postData()?.includes(requirement);
    let payload;
    const capture = async (route) => {
      if (payload || !matchingAction(route.request())) return route.fallback();
      const response = await route.fetch({ maxRedirects: 0 });
      const body = await response.body();
      payload = { ok: response.ok(), bytes: body.length, requestBytes: route.request().postDataBuffer()?.length ?? 0 };
      await route.fulfill({ response, body });
    };
    await page.route(`${appUrl}/match`, capture);
    await pick.click();
    const results = page.getByRole("region", { name: "Matching results" });
    await results.getByRole("link", { name: rows[26].title, exact: true }).waitFor();
    const cardsMs = Math.round(performance.now() - shellStart);
    await page.unroute(`${appUrl}/match`, capture);
    if (!payload?.ok || !(payload.bytes > 0)) throw new Error("Matching browser benchmark received an invalid candidate response.");
    const initialCards = await results.getByRole("listitem").count();
    if (initialCards !== Math.min(24, expected.length)) throw new Error("The matching browser result exceeded the expected page.");
    if (pageTwo) {
      await page.getByRole("button", { name: "Next page", exact: true }).click();
      await page.getByText(`Page 2 of ${pages}`, { exact: true }).waitFor();
    }
    await page.getByRole("button", { name: "Show map" }).click();
    await page.getByText(new RegExp(`of ${expected.length} matching listings located in this map area`)).waitFor();
    const map = page.getByLabel("Map of matching listings");
    await map.scrollIntoViewIfNeeded();
    const box = await map.boundingBox();
    if (!box) throw new Error("The matching map did not render.");
    const pendingPan = page.waitForResponse((response) => matchingAction(response.request()));
    const mapStart = performance.now();
    await page.mouse.move(box.x + 100, box.y + 130);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 160, { steps: 5 });
    await page.mouse.up();
    if (!(await pendingPan).ok()) throw new Error("The matching map could not pan.");
    console.log(JSON.stringify({ version, route: "private matching", size, candidates: seen.size, pages, pageTwo,
      initialCards, mapTotal: viewport.viewportTotal, mobileWidth: 390, coldMobileCardsMs: cardsMs,
      shellBytes, matchingRequestBytes: payload.requestBytes, matchingResponseBytes: payload.bytes, mapPanMs: Math.round(performance.now() - mapStart),
      rpcPerResultPage: 1, rpcPerViewport: 1 }));
  } finally {
    await context.close();
  }
}

async function measureSurface(browser, { appUrl, apiUrl, route, version, size }) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  let errors = 0;
  page.on("pageerror", () => { errors++; });
  try {
    await page.route("**/*", (request) => [appUrl, apiUrl].includes(new URL(request.request().url()).origin) ? request.continue() : request.abort());
    await page.addInitScript(() => {
      localStorage.setItem("plotss_consent", "denied");
      window.plotssBenchVitals = { lcp: null, lcpElement: null, cls: 0 };
      if (PerformanceObserver.supportedEntryTypes.includes("largest-contentful-paint")) new PerformanceObserver((list) => {
        const latest = list.getEntries().at(-1);
        if (latest) {
          window.plotssBenchVitals.lcp = Math.round(latest.startTime);
          const element = latest.element;
          if (element) {
            window.plotssBenchVitals.lcpElement = element.tagName.toLowerCase();
            if (element instanceof HTMLImageElement) {
              window.plotssBenchVitals.lcpImage = { width: element.clientWidth, height: element.clientHeight,
                intrinsicWidth: element.naturalWidth, loading: element.loading, decoding: element.decoding, priority: element.fetchPriority };
            }
          }
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      if (PerformanceObserver.supportedEntryTypes.includes("layout-shift")) new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.plotssBenchVitals.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const start = performance.now();
    const response = await page.goto(appUrl + route, { waitUntil: "load" });
    if (!response?.ok()) throw new Error("Could not measure the public surface in a real browser.");
    await page.getByRole("heading", { level: 1 }).waitFor({ state: "visible" });
    await expect(page.getByRole("heading", { name: "Page failed to load", exact: true })).toHaveCount(0);
    const firstHeadingMs = Math.round(performance.now() - start);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const stats = await page.evaluate(() => {
      const records = performance.getEntriesByType("resource");
      const sum = (key) => records.filter(({ initiatorType }) => initiatorType === key).reduce((total, item) => total + item.transferSize, 0);
      const unique = [...new Map(records.map(item => [item.name, item])).values()];
      const images = unique.filter(({ name }) => /\.(?:avif|webp|png|jpe?g|svg)(?:\?|$)|\/_next\/image\?/.test(name));
      const panorama = images.filter(({ name }) => /\/corridor\/corridor[^/]*\.webp$/.test(new URL(name).pathname));
      const nav = performance.getEntriesByType("navigation")[0];
      const submit = document.querySelector('form[aria-label="Find a property"] button[type="submit"]');
      const searchVisible = submit?.getBoundingClientRect();
      const cards = [...document.querySelectorAll('[id^="featured-card-"], [id^="search-card-"]')]
        .filter((element) => element.getClientRects().length > 0).length;
      const catalogueFollowup = records.filter(({ name }) => new URL(name).pathname === "/api/marketplace-search").length;
      return { ...window.plotssBenchVitals, scriptTransfer: sum("script"), imageTransfer: sum("img"),
        totalImageTransfer: images.reduce((total, item) => total + item.transferSize, 0),
        panorama: panorama.map(item => ({ path: new URL(item.name).pathname, initiator: item.initiatorType, bytes: item.transferSize })),
        ttfb: Math.round(nav?.responseStart ?? 0), searchFitsViewport: searchVisible ? searchVisible.bottom <= innerHeight : null,
        cards, catalogueFollowup, resourceRequests: records.length, uniqueRequests: unique.length };
    });
    if (route === "/" && version === "phase3" && (stats.cards !== Math.min(3, size) || stats.catalogueFollowup)) {
      throw new Error("Home violated the three-card bound or loaded catalogue results after navigation.");
    }
    if (errors) throw new Error(`Public surface had ${errors} uncaught browser errors.`);
    return { firstHeadingMs, ...stats, errors };
  } finally { await page.close(); }
}

export async function measureMarketplace({ apiUrl, appUrl, publicKey, privateKey }) {
  const phase2 = process.env.PLOTSS_LOCAL_DB_PHASE === "phase2";
  const phase3 = process.env.PLOTSS_LOCAL_DB_PHASE === "phase3";
  const phase1c = process.env.PLOTSS_LOCAL_DB_PHASE === "phase1c" || phase2 || phase3;
  const phase1b = process.env.PLOTSS_LOCAL_DB_PHASE === "phase1b" || phase1c;
  const warehouse = process.env.PLOTSS_LOCAL_DB_PHASE === "phase1a" || phase1b;
  const mixed = phase1c || (phase1b && process.env.PLOTSS_BENCH_INDUSTRIAL_MIXED === "1");
  const ports = phase3 && process.env.PLOTSS_PHASE6_LOCAL === "1" ? [56031, 43237] : phase3 ? [56131, 43236] : phase2 ? [56131, 43235] : phase1c ? [56031, 43234] : phase1b ? [55931, 43233] : warehouse ? [55831, 43231] : [55731, 43228];
  if (apiUrl !== `http://127.0.0.1:${ports[0]}` || appUrl !== `http://127.0.0.1:${ports[1]}`) throw new Error("Benchmark requires the owned local ports.");
  const phaseName = phase3 ? "phase3" : phase2 ? "phase2" : phase1c ? "phase1c" : phase1b ? "phase1b" : warehouse ? "phase1a" : "phase0e";
  const mode = process.env.PLOTSS_BENCH_MODE || "paired";
  if (!["candidate", "paired"].includes(mode) || (mode === "candidate" && !phase3)) throw new Error("Choose a supported benchmark mode.");
  const dirs = mode === "candidate" || (phase1b && !phase3)
    ? [{ dir: snapshot("final", phaseName), candidate: true }]
    : [{ dir: snapshot("baseline", phaseName), candidate: false }, { dir: snapshot("final", phaseName), candidate: true }];
  const service = createClient(apiUrl, privateKey, { auth: { persistSession: false } });
  const env = { ...process.env, PLOTSS_AUTH_PROVIDER: "supabase", PLOTSS_LOCAL_BROWSER_BUILD: "0", PLOTSS_LOCAL_WEB_DEV: "0",
    NEXT_PUBLIC_SUPABASE_URL: apiUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    SUPABASE_SERVICE_ROLE_KEY: privateKey, NEXT_PUBLIC_SITE_URL: appUrl, NEXT_TELEMETRY_DISABLED: "1", GROQ_API_KEY: "", XAI_API_KEY: "",
    EMAIL_PROVIDER: "local-stub", WHATSAPP_PROVIDER: "local-stub", PLOTSS_LOCAL_SKIP_REMOTE_FONTS: "1" };
  for (const { dir } of dirs) {
    if (warehouse && process.env.PLOTSS_BENCH_REUSE_BUILDS === "1" && existsSync(join(dir, ".next", "BUILD_ID"))) continue;
    const build = spawnSync(process.execPath, [executable(dir), "build", "--webpack"], { cwd: dir, env, stdio: "inherit" });
    if (build.status !== 0) throw new Error("The benchmark production build failed.");
  }

  const prefix = `${phaseName}-bench-${randomUUID()}`;
  const email = `${prefix}@example.invalid`;
  const password = `LocalFixture-${randomUUID()}`;
  const owner = checked(await service.auth.admin.createUser({ email, password, email_confirm: true }), "Could not seed benchmark owner.").user.id;
  const ids = Array.from({ length: 300 }, () => randomUUID());
  const searchFilters = mixed ? { city: "Ghaziabad", sort: "newest" } : { city: "Ghaziabad", category: "Warehousing", type: "rent" };
  const searchPath = warehouse ? "/search?" + new URLSearchParams({ ...searchFilters, filtered: "1" }) : "/search";
  const routeNames = phase3 ? ["/", searchPath, `/listing/${prefix}-1`, "/match", "/login"]
    : warehouse ? ["/", searchPath] : ["/", searchPath, `/listing/${prefix}-1`, "/blog", "/dashboard/buyer"];
  const browserFailures = [];
  try {
    const cookies = new Map();
    const client = createServerClient(apiUrl, publicKey, {
      cookies: { getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
        setAll: (changed) => { for (const { name, value } of changed) cookies.set(name, value); } },
    });
    checked(await client.auth.signInWithPassword({ email, password }), "Could not authenticate the benchmark buyer.");
    const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const city = checked(await service.from("cities").select("id").eq("slug", "ghaziabad").single(), "Missing benchmark city reference.");
    const category = checked(await service.from("categories").select("id").eq("slug", warehouse ? "warehousing" : "industrial").single(), "Missing benchmark category reference.");
    const industrial = mixed ? checked(await service.from("categories").select("id").eq("slug", "industrial").single(), "Missing benchmark industrial reference.") : null;
    const rows = ids.map((id, index) => ({ id, slug: `${prefix}-${index + 1}`, title: `Synthetic benchmark listing ${index + 1}`,
      price: 48_000_000, area_value: 2, area_unit: "acre", owner_id: owner, city_id: city.id, category_id: category.id,
      listing_type: "sale", status: index < 30 ? "live" : "draft",
      ...(warehouse && { listing_type: "rent", area_unit: "sqft", area_value: 20000, price: 25, asking_basis: "per_sqft",
        chargeable_area_sqft: 20000, billing_period: "month", lat: 28.55 + (index % 28) / 100, lng: 77.33 + (index % 23) / 100,
        details: { warehouse_spec: { usable: { unit: "sqft", value: "17500" }, docks: 0 } } }),
      ...(mixed && { created_at: new Date(Date.UTC(2026, 0, 1) - index * 86400000).toISOString() }),
      ...(phase3 && { hero_image: index % 3 === 2 ? "/listings/industrial-3.jpg" : "/listings/warehouse-2.jpg" }),
      ...(mixed && index % 3 === 2 && { category_id: industrial.id, listing_type: "sale", area_unit: "sqm", area_value: 2400,
        asking_basis: "total", price: 48000000, chargeable_area_sqft: null, billing_period: null,
        details: { land_spec: { offered: { value: "2400", unit: "sqm" }, price: { amount: "20000", unit: "sqm", basis: "per_unit" },
          layout: "Single contiguous parcel", frontage: { value: "36", unit: "m" }, approach: { value: index === 26 ? "9" : "7.5", unit: "m" } } } }),
    }));
    const seeded = await service.from("properties").insert(rows);
    if (seeded.error) throw new Error(`Could not create the benchmark catalogue (${seeded.error.code}): ${seeded.error.message}`);
    if (phase1c) {
      checked(await service.from("account_capabilities").update({ can_sell: true }).eq("user_id", owner), "Could not authorize the benchmark lister.");
      const confirmed = checked(await client.rpc("marketplace_record_availability", {
        listing: ids[26], expected_revision: 0, previous_event: null, request_key: randomUUID(), operation: "confirm",
      }), "Could not record an explicit benchmark statement.");
      if (confirmed !== "ok") throw new Error("The benchmark lister could not confirm the selected property.");
    }
    for (const size of [30, 300]) {
      if (size === 300) for (let start = 30; start < ids.length; start += 50) {
        checked(await service.from("properties").update({ status: "live" }).in("id", ids.slice(start, start + 50)), "Could not expand the benchmark catalogue.");
      }
      const inventory = await service.rpc("marketplace_listings", {}, { get: true, count: "exact" }).select("id", { head: true });
      if (inventory.error || inventory.count !== size) throw new Error("The benchmark needs an otherwise empty public catalogue.");
      if (phase3) await measureScopedCounts(service, size);
      for (const { dir, candidate } of dirs) {
        const paged = phase1b || candidate;
        const version = phase3 ? (candidate ? "phase3" : "phase2-source") : phase1b ? phaseName : candidate ? "candidate" : warehouse ? "phase0e" : "phase0d";
        const app = spawn(process.execPath, [executable(dir), "start", "--hostname", "127.0.0.1", "--port", String(ports[1])], { cwd: dir, env, stdio: ["ignore", "pipe", "inherit"] });
        const exited = new Promise((resolve) => app.once("exit", resolve));
        try {
          await Promise.race([new Promise((resolve) => app.stdout.on("data", (chunk) => {
            if (String(chunk).includes("Ready in")) resolve();
          })), exited.then(() => { throw new Error("Benchmark server exited during startup."); }), setTimeout(20_000, false).then((ready) => {
            if (!ready) throw new Error("Benchmark server did not become ready.");
          })]);
          if (warehouse) {
            const browser = await chromium.launch();
            try {
              if (phase3) for (const route of routeNames) {
                const samples = [];
                for (let n = 0; n < 6; n++) samples.push(await measureSurface(browser, { appUrl, apiUrl, route, version, size }));
                console.log(JSON.stringify({ mode, version, size, route: route.replace(prefix, "fixture"), mobileWidth: 390, surface: samples }));
              }
              const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
              await page.route("**/*", (route) => [appUrl, apiUrl].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
              await page.addInitScript(() => localStorage.setItem("plotss_consent", "denied"));
              const start = performance.now();
              const mobile = await page.goto(appUrl + searchPath, { waitUntil: "domcontentloaded" });
              const domMs = Math.round(performance.now() - start);
              const cards = page.locator('[id^="search-card-"]:visible');
              await cards.first().waitFor({ state: "visible", timeout: 8000 }).catch(() => undefined);
              const count = await cards.count();
              if (!mobile?.ok() || count !== (paged ? 24 : size)) throw new Error(
                `Mobile benchmark inventory mismatch in ${version} (${size} fixtures, HTTP ${mobile?.status()}, ${count} cards, search screen ${await page.locator("#search-page-root").count()}).`);
              console.log(JSON.stringify({ version, mixed, size, mobileWidth: 390,
                coldMobileDomMs: domMs, coldMobileCardsMs: Math.round(performance.now() - start), renderedCards: count }));
              if (paged) {
                const next = performance.now();
                await page.getByRole("link", { name: "Next page" }).click();
                await page.getByText(/Page 2 of /).waitFor();
                const pageTwoMs = Math.round(performance.now() - next);
                const beyondFirst = await page.locator('[id^="search-card-"]:visible').count();
                if (phase3) await page.goto(appUrl + searchPath, { waitUntil: "load" });
                const mapControl = page.locator('button[title="Map View"]:visible');
                const map = page.getByLabel("Map of matching listings");
                // Phase 2's map button is enabled before hydration. Its mobile
                // Filters control exposes the real hydration state in both builds.
                await expect(page.getByRole("button", { name: "Filters", exact: true })).toBeEnabled();
                const isViewport = (r) => r.url().endsWith("/api/marketplace-search") &&
                  r.request().method() === "POST" && !!r.request().postDataJSON()?.viewport;
                const activationStarted = performance.now();
                await Promise.all([
                  page.waitForResponse(isViewport, { timeout: 15_000 }),
                  mapControl.click(),
                ]);
                await expect(map).toBeVisible();
                await expect(page.getByText(new RegExp(`of ${size} matching listings located in this map area`))).toBeVisible();
                const mapActivationMs = Math.round(performance.now() - activationStarted);
                await map.scrollIntoViewIfNeeded();
                const bounds = await map.boundingBox();
                if (!bounds) throw new Error("Benchmark map did not render.");
                const pending = page.waitForResponse(isViewport, { timeout: 15_000 });
                const pan = performance.now();
                await page.mouse.move(bounds.x + 110, bounds.y + 140);
                await page.mouse.down();
                await page.mouse.move(bounds.x + 210, bounds.y + 190, { steps: 5 });
                await page.mouse.up();
                const moved = await pending;
                const mapped = await moved.json();
                const mapPanMs = Math.round(performance.now() - pan);
                if (!moved.ok() || mapped.total !== size) throw new Error("Map pan did not preserve the catalogue filter.");
                const seen = new Set();
                const pageCount = Math.ceil(size / 24);
                for (let number = 1; number <= pageCount; number++) {
                  const response = await fetch(`${appUrl}/api/marketplace-search`, { method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ filters: { ...searchFilters, page: number } }),
                    signal: AbortSignal.timeout(15_000) });
                  const result = await response.json();
                  if (!response.ok || result.page !== number || result.total !== size || result.listings.length > 24) {
                    throw new Error("A benchmark page had the wrong scope.");
                  }
                  for (const listing of result.listings) {
                    if (!listing.slug.startsWith(prefix) || seen.has(listing.id)) throw new Error("Duplicate or unrelated benchmark result.");
                    seen.add(listing.id);
                  }
                }
                if (seen.size !== size) throw new Error("Benchmark pagination omitted an eligible listing.");
                if (mixed) {
                  const response = await fetch(`${appUrl}/api/marketplace-search`, { method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ filters: { city: "Ghaziabad", category: "Industrial", minApproach: 9 } }),
                    signal: AbortSignal.timeout(15_000) });
                  const qualified = await response.json();
                  if (!response.ok || qualified.total !== 1 || qualified.listings[0]?.id !== ids[26]) {
                    throw new Error("An industrial plot after the first unfiltered page was not discovered.");
                  }
                }
                if (phase1c) {
                  const filters = { ...searchFilters, recent: "1" };
                  const point = { south: 28, north: 30, west: 76, east: 79 };
                  const replies = await Promise.all([{}, { viewport: point }].map((view) => fetch(`${appUrl}/api/marketplace-search`, {
                    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filters, ...view }),
                    signal: AbortSignal.timeout(15_000),
                  })));
                  const [results, locations] = await Promise.all(replies.map((reply) => reply.json()));
                  if (!replies.every((reply) => reply.ok) || results.total !== 1 || locations.total !== 1 ||
                    results.listings[0]?.id !== ids[26] || locations.points[0]?.count !== 1) {
                    throw new Error("Recent availability did not select the same beyond-page-one offer on the list and map.");
                  }
                  console.log(JSON.stringify({ version, size, recentMatches: results.total, recentMapMatches: locations.total }));
                }
                console.log(JSON.stringify({ version, mixed, size, pageTwoMs, pageTwoItems: beyondFirst,
                  mapActivationMs, mapPanMs, mapTotal: mapped.total, mapGroups: mapped.points.length, pageCount, uniqueAcrossPages: seen.size }));
              }
              if (phase2 || phase3) await measureMatching({ browser, client, appUrl, apiUrl, cookies, rows, size, version });
            } catch (error) {
              if (!phase3) throw error;
              const message = `${version} at ${size} offers: ${error.message.split("\n")[0]}`;
              browserFailures.push(message);
              console.error(message);
            } finally {
              await browser.close();
            }
          }
          for (const route of routeNames) {
            const samples = [];
            const headers = route.startsWith("/dashboard") ? { cookie } : undefined;
            for (let sample = 0; sample < 6; sample += 1) {
              const now = performance.now();
              const response = await fetch(`${appUrl}${route}`, {
                headers: { ...headers, connection: "close" }, redirect: "error", signal: AbortSignal.timeout(15_000),
              }).catch((error) => {
                throw new Error(`HTML fetch failed for ${route.replace(prefix, "fixture")} (${error.cause?.code ?? error.cause?.message ?? error.name}).`);
              });
              const ttfb = Math.round(performance.now() - now);
              const html = await response.text();
              const marker = route.startsWith("/listing/") ? 'id="property-detail-page"' : "<main";
              if (!response.ok || !html.includes(marker)) throw new Error(`Could not measure a valid benchmark document for ${route.replace(prefix, "fixture")} (HTTP ${response.status}).`);
              const seen = new Set(html.match(new RegExp(`${prefix}-\\d+`, "g")) ?? []).size;
              samples.push({ ttfb, bytes: Buffer.byteLength(html), seen });
            }
            const [cold, ...warm] = samples;
            const timings = warm.map(({ ttfb }) => ttfb);
            let rscBytes;
            if (phase3) {
              const expected = new URL(route, appUrl);
              const flight = (url) => fetch(url, {
                headers: { ...headers, connection: "close", RSC: "1" }, redirect: "manual", signal: AbortSignal.timeout(15_000),
              }).catch((error) => {
                throw new Error(`Flight fetch failed for ${route.replace(prefix, "fixture")} (${error.cause?.code ?? error.cause?.message ?? error.name}).`);
              });
              let response = await flight(expected);
              if (response.status === 307 && response.headers.has("location")) {
                const target = new URL(response.headers.get("location"), expected);
                const normalized = new URL(target);
                normalized.searchParams.delete("_rsc");
                if (!target.searchParams.has("_rsc") || normalized.href !== expected.href) {
                  throw new Error("App Router flight redirected outside the expected local page.");
                }
                await response.body?.cancel();
                response = await flight(target);
              }
              if (!response.ok || !response.headers.get("content-type")?.includes("text/x-component")) throw new Error("Could not measure an App Router flight response.");
              const payload = await response.text();
              rscBytes = Buffer.byteLength(payload);
              if (route === "/" && candidate && (cold.seen !== 3 || new Set(payload.match(new RegExp(`${prefix}-\\d+`, "g")) ?? []).size !== 3)) {
                throw new Error("Home serialized inventory beyond the three approved previews.");
              }
            }
            console.log(JSON.stringify({ version, mixed, size, route: route.replace(prefix, "fixture"), rscBytes,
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
  if (browserFailures.length) throw new Error(`Browser benchmark failures: ${browserFailures.join(" | ")}`);
}
