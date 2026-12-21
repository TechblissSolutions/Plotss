import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";
import { clerkCheckOrigin, clerkCheckPort } from "./config.mjs";

export default defineConfig({
  testDir: "./tests",
  testMatch: "login.spec.ts",
  workers: 1,
  reporter: "line",
  timeout: 90_000,
  outputDir: "../../.supabase-local/clerk-check-test",
  use: { baseURL: clerkCheckOrigin, trace: "off", screenshot: "off", video: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "node scripts/clerk-dev-check.mjs",
    cwd: resolve(__dirname, "../.."),
    port: Number(clerkCheckPort),
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
