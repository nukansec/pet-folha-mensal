import { test, expect } from "@playwright/test";

/**
 * Rotas /api/google/* (Fase 1, só servidor). O servidor de teste recebe
 * GOOGLE_* fictícios do playwright.config.ts; nenhum teste chega ao Google:
 * os redirecionamentos não são seguidos e não existe sessão real.
 */
const SAME_ORIGIN = { origin: "http://127.0.0.1:5013", "sec-fetch-site": "same-origin" };

test.describe("login com Google no servidor", () => {
  test.beforeEach(async ({ request }, testInfo) => {
    // Rotas de API não dependem da tela: basta um projeto.
    test.skip(testInfo.project.name !== "desktop", "rotas de API rodam só no projeto desktop");
    const session = await (await request.get("/api/google/session")).json();
    test.skip(
      session.configured !== true,
      "servidor reaproveitado sem as variáveis fictícias; pare o next dev e rode de novo",
    );
  });

  test("sessão sem cookie responde não autenticado e sem cache", async ({ request }) => {
    const response = await request.get("/api/google/session");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({
      configured: true,
      authenticated: false,
      email: null,
      name: null,
      sub: null,
      picture: null,
    });
  });

  test("sessão com cookie forjado continua não autenticada", async ({ request }) => {
    const response = await request.get("/api/google/session", {
      headers: { cookie: "pet_google=v1.AAAA.AAAA.AAAA" },
    });
    expect((await response.json()).authenticated).toBe(false);
  });

  test("login redireciona ao Google com PKCE S256 e state em cookie curto", async ({ request }) => {
    const response = await request.get("/api/google/login", { maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(response.headers()["cache-control"]).toContain("no-store");

    const location = new URL(response.headers()["location"]);
    expect(location.origin + location.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const params = location.searchParams;
    expect(params.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(params.get("state")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(params.get("nonce")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(params.get("redirect_uri")).toBe("http://127.0.0.1:5013/api/google/callback");
    expect(params.get("scope")).toBe("openid email profile https://www.googleapis.com/auth/drive.file");
    expect(params.get("prompt")).toBe("consent");
    expect(params.has("code_verifier")).toBe(false);

    const setCookie = response.headersArray().filter((header) => header.name.toLowerCase() === "set-cookie");
    expect(setCookie).toHaveLength(1);
    const cookie = setCookie[0].value;
    expect(cookie).toMatch(/^pet_google_oauth=v1\./);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Path=\/api\/google/);
    expect(cookie).toMatch(/Max-Age=600/);
    // O cookie é selado: nem state nem verifier aparecem em texto aberto.
    expect(cookie).not.toContain(params.get("state")!);
  });

  test("callback sem o cookie do fluxo recusa o state e não cria sessão", async ({ request }) => {
    const response = await request.get("/api/google/callback?state=forjado&code=codigo-ficticio", {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(response.headers()["location"]).toBe("/?login=erro&motivo=estado");
    const cookies = response.headersArray().filter((header) => header.name.toLowerCase() === "set-cookie");
    expect(cookies.some((header) => /^pet_google=/.test(header.value))).toBe(false);
    expect(cookies.some((header) => /^pet_google_oauth=;/.test(header.value))).toBe(true);
  });

  test("callback com state diferente do cookie é recusado antes de falar com o Google", async ({ request }) => {
    const login = await request.get("/api/google/login", { maxRedirects: 0 });
    const flowCookie = login.headers()["set-cookie"].split(";")[0];
    const response = await request.get("/api/google/callback?state=outro&code=codigo-ficticio", {
      maxRedirects: 0,
      headers: { cookie: flowCookie },
    });
    expect(response.headers()["location"]).toBe("/?login=erro&motivo=estado");
  });

  test("token sem sessão responde 401; de outra origem, 403; por GET, 405", async ({ request }) => {
    const unauthenticated = await request.post("/api/google/token", { headers: SAME_ORIGIN });
    expect(unauthenticated.status()).toBe(401);
    expect(unauthenticated.headers()["cache-control"]).toContain("no-store");
    expect((await unauthenticated.json()).reconnect).toBe(true);

    const forged = await request.post("/api/google/token", {
      headers: { ...SAME_ORIGIN, cookie: "pet_google=v1.AAAA.AAAA.AAAA" },
    });
    expect(forged.status()).toBe(401);
    expect(forged.headers()["set-cookie"]).toMatch(/^pet_google=;/);

    const crossSite = await request.post("/api/google/token", {
      headers: { origin: "https://exemplo.invalid", "sec-fetch-site": "cross-site" },
    });
    expect(crossSite.status()).toBe(403);

    // Sem Origin e sem Sec-Fetch-Site (nenhum navegador atual faz isso em POST): recusa.
    expect((await request.post("/api/google/token")).status()).toBe(403);

    expect((await request.get("/api/google/token")).status()).toBe(405);
  });

  test("logout só por POST da mesma origem e apaga o cookie", async ({ request }) => {
    const response = await request.post("/api/google/logout", { headers: SAME_ORIGIN });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ authenticated: false, revoked: false });
    const cleared = response.headersArray().filter((header) => header.name.toLowerCase() === "set-cookie");
    expect(cleared.some((header) => /^pet_google=;.*Max-Age=0/i.test(header.value))).toBe(true);
    expect(cleared.some((header) => /^pet_google_oauth=;.*Max-Age=0/i.test(header.value))).toBe(true);

    const crossSite = await request.post("/api/google/logout", {
      headers: { origin: "https://exemplo.invalid" },
    });
    expect(crossSite.status()).toBe(403);
    expect((await request.get("/api/google/logout")).status()).toBe(405);
  });
});
