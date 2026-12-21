import { clerk, clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { clerkCheckOrigin, clerkCheckPath, getClerkCheckConfig, isSyntheticClerkEmail } from "../config.mjs";

test.beforeAll(async () => {
  const config = getClerkCheckConfig();
  if (process.env.PLOTSS_CLERK_DEV_CHECK !== "1" || !config || !isSyntheticClerkEmail(process.env.PLOTSS_CLERK_TEST_EMAIL)) {
    throw new Error("Configure the approved development instance and synthetic test email through npm run clerk:check:test.");
  }
  const preflight = await fetch(`${clerkCheckOrigin}${clerkCheckPath}/session`, { redirect: "manual" });
  if (preflight.status !== 401) throw new Error("The harness could not verify the development instance.");
  await clerkSetup({ publishableKey: config.publishableKey }).catch(() => { throw new Error("Clerk development testing setup failed."); });
});

test("real Clerk sign-in, server session, refresh, new tab and sign-out", async ({ page, context }) => {
  const endpoint = `${clerkCheckPath}/session`;
  const denied = await page.request.get(endpoint);
  expect(denied.status()).toBe(401);
  expect(denied.headers()["cache-control"]).toContain("no-store");
  expect(await denied.json()).toEqual({ signedIn: false, accountLinked: false, plotssAccess: false });

  try {
    await setupClerkTestingToken({ page });
    await page.goto(clerkCheckPath);
    await clerk.loaded({ page });
    await expect(page.locator('input[name="identifier"]')).toBeVisible();
    await clerk.signIn({ page, signInParams: { strategy: "email_code", identifier: process.env.PLOTSS_CLERK_TEST_EMAIL! } });
  } catch {
    throw new Error("The real Clerk sign-in widget or synthetic email-code flow failed.");
  }

  const identity = await page.evaluate(() => window.Clerk?.user?.id);
  expect(Boolean(identity)).toBe(true);

  const pendingTask = await page.evaluate(() => {
    const session = window.Clerk?.session;
    return session?.status === "pending" ? session.currentTask?.key ?? "unknown" : null;
  });
  if (pendingTask) {
    const pending = await page.request.get(endpoint);
    expect(pending.status()).toBe(401);
    expect(await pending.json()).toEqual({ signedIn: false, accountLinked: false, plotssAccess: false });
    await clerk.signOut({ page });
    await expect.poll(async () => (await page.request.get(endpoint)).status()).toBe(401);
    throw new Error(`Clerk accepted the email code. The session still requires ${pendingTask}. Protected access stayed denied and the pending session signed out.`);
  }

  await page.reload();
  await expect(page.getByText("Clerk signed in, Plotss account not linked.")).toBeVisible();
  const signedIn = await page.request.get(endpoint);
  expect(signedIn.status()).toBe(200);
  expect(signedIn.headers()["cache-control"]).toContain("no-store");
  expect(await signedIn.json()).toEqual({ signedIn: true, accountLinked: false, plotssAccess: false });
  await page.reload();
  await expect(page.getByText("Clerk signed in, Plotss account not linked.")).toBeVisible();
  await clerk.loaded({ page });
  expect(await page.evaluate((subject) => window.Clerk?.user?.id === subject, identity)).toBe(true);

  const tab = await context.newPage();
  await setupClerkTestingToken({ page: tab }).catch(() => { throw new Error("Clerk test setup for the new tab failed."); });
  await tab.goto(clerkCheckPath);
  await expect(tab.getByText("Clerk signed in, Plotss account not linked.")).toBeVisible();
  await clerk.loaded({ page: tab });
  expect(await tab.evaluate((subject) => window.Clerk?.user?.id === subject, identity)).toBe(true);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect.poll(async () => (await page.request.get(endpoint)).status()).toBe(401);
});
