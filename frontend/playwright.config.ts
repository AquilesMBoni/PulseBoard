import { defineConfig } from "@playwright/test";
// Pré-requisito: API Spring rodando em http://localhost:8080 (o Next faz proxy de /api).
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  webServer: { command: "npm run dev", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 120_000 },
});
