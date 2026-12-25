// End-to-end tests on the demo build (no server, data in the browser): `npm run e2e`.
import { defineConfig, devices } from "@playwright/test";

const chrome = process.env.E2E_CHROME ? { launchOptions: { executablePath: process.env.E2E_CHROME } } : {};

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:8199", trace: "retain-on-failure", ...chrome },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, ...chrome } },
    { name: "phone", use: { ...devices["Pixel 7"], ...chrome } },
  ],
  webServer: {
    command: "EXPO_PUBLIC_DEMO=1 npx expo export -p web --output-dir dist-e2e && node e2e/serve.mjs dist-e2e 8199",
    url: "http://localhost:8199",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
