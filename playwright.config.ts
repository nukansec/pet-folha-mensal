import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";

// Login com Google nos testes: valores fictícios, gerados a cada execução.
// O Next não sobrescreve variáveis já definidas no processo, então eles valem
// mesmo que exista um .env.local. Nenhuma chamada real ao Google é feita.
const googleTestEnv = {
  GOOGLE_CLIENT_ID: "cliente-e2e.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: randomBytes(16).toString("hex"),
  GOOGLE_SESSION_SECRET: randomBytes(32).toString("hex"),
  GOOGLE_REDIRECT_ORIGIN: "http://127.0.0.1:5013",
};

// Versão fictícia do site, para testar o aviso de versão nova (UpdateNotice).
const versionTestEnv = { VERCEL_GIT_COMMIT_SHA: "versao-e2e" };

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5013",
    locale: "pt-BR",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command:
      "node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 -p 5013",
    url: "http://127.0.0.1:5013",
    reuseExistingServer: !process.env.CI,
    env: { ...googleTestEnv, ...versionTestEnv },
    timeout: 120_000,
  },
});
