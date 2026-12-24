import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: { channel: process.env.CI ? undefined : "chrome" },
  expect: { timeout: 12000 },
});
