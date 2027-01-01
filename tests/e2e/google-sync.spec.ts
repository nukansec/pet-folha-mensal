import { test, expect, type Page, type Route } from "@playwright/test";

// Cópia no Google Drive (Fase 2, ADR 0004) com as rotas /api/google/* e a
// Drive API simuladas por page.route: nenhuma chamada real ao Google.
// Dados 100% fictícios.

const SUB = "sub-ficticio-e2e";
const sessionUser = { sub: SUB, email: "pessoa@exemplo.invalid", name: "Participante sintético" };
const profile = {
  id: "perfil-e2e",
  name: "Participante sintético",
  role: "Monitor(a)",
  gatNumber: "01",
  createdAt: "2026-10-01T00:00:00.000Z",
};
const activity = {
  id: "a1",
  date: "2026-11-10",
  start: "14:00",
  end: "15:30",
  modality: "Interação em tempo real (Síncrona)",
  description: "Reunião sintética do GAT",
  local: "Sala fictícia",
  descricao: "Pauta fictícia",
  hours: 1.5,
};
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Location" };

interface FakeFile {
  id: string;
  name: string;
  mimeType?: string;
  parents?: string[];
  appProperties: Record<string, string>;
  content?: string;
  size?: number;
  modifiedTime: string;
  trashed?: boolean;
}

class FakeDrive {
  files = new Map<string, FakeFile>();
  private seq = 0;
  private clock = Date.parse("2026-11-20T12:00:00Z");
  private stamp() {
    this.clock += 1000;
    return new Date(this.clock).toISOString();
  }
  reserveId() {
    return `f${++this.seq}`;
  }
  create(meta: Partial<FakeFile>, content?: string, size?: number) {
    const file: FakeFile = {
      id: meta.id ?? this.reserveId(),
      name: meta.name ?? "sem nome",
      mimeType: meta.mimeType,
      parents: meta.parents,
      appProperties: meta.appProperties ?? {},
      content,
      size,
      modifiedTime: this.stamp(),
    };
    this.files.set(file.id, file);
    return file;
  }
  update(id: string, meta: Partial<FakeFile>, content?: string, size?: number) {
    const file = this.files.get(id)!;
    Object.assign(file, { ...meta, appProperties: { ...file.appProperties, ...meta.appProperties } });
    if (content !== undefined) file.content = content;
    if (size !== undefined) file.size = size;
    file.modifiedTime = this.stamp();
    return file;
  }
  byKind(kind: string) {
    return [...this.files.values()].filter((file) => !file.trashed && file.appProperties.petFolha === kind);
  }
}

function monthCopy(monthKey: string, activities: object[], user: object = profile) {
  return JSON.stringify({ version: "1.3", exportedAt: "2026-11-20T12:00:00Z", user, monthKey, activities });
}

function parseMultipart(body: string, contentType: string) {
  const boundary = /boundary=([^;]+)/.exec(contentType)![1];
  const parts = body
    .split(`--${boundary}`)
    .slice(1, -1)
    .map((part) => part.split("\r\n\r\n").slice(1).join("\r\n\r\n").replace(/\r\n$/, ""));
  return { meta: JSON.parse(parts[0]), content: parts[1] };
}

async function mockGoogle(page: Page, drive: FakeDrive, options: { authenticated: boolean; configured?: boolean }) {
  const state = { ...options, configured: options.configured ?? true, rejectNextDocx: false };
  const resumable = new Map<string, { id?: string; meta: Partial<FakeFile> }>();
  let uploads = 0;
  await page.route("**/api/google/session", (route) =>
    route.fulfill({
      json: state.authenticated
        ? { configured: state.configured, authenticated: true, ...sessionUser, picture: null }
        : { configured: state.configured, authenticated: false, sub: null, email: null, name: null, picture: null },
    }),
  );
  await page.route("**/api/google/token", (route) =>
    route.fulfill({ json: { accessToken: "token-ficticio", expiresAt: Date.now() + 3_600_000 } }),
  );
  await page.route("**/api/google/logout", (route) => {
    state.authenticated = false;
    return route.fulfill({ json: { authenticated: false, revoked: true } });
  });
  await page.route("**/api/google/login*", (route) => {
    state.authenticated = true;
    return route.fulfill({ status: 303, headers: { location: "/" } });
  });
  await page.route("https://www.googleapis.com/**", async (route: Route) => {
    const request = route.request();
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(request.url());
    // A URL de sessão do envio resumable já é autorizada; o resto exige o token.
    if (!url.pathname.startsWith("/upload-session/"))
      expect(request.headers().authorization).toBe("Bearer token-ficticio");
    const method = request.method();
    const id = /\/files\/([^/?]+)/.exec(url.pathname)?.[1];
    const json = (body: object, status = 200) => route.fulfill({ status, json: body, headers: CORS });
    if (url.pathname === "/drive/v3/files/generateIds") return json({ ids: [drive.reserveId()] });
    if (url.pathname.startsWith("/upload-session/")) {
      const upload = resumable.get(url.pathname)!;
      if (state.rejectNextDocx) {
        state.rejectNextDocx = false;
        return route.fulfill({ status: 503, headers: CORS });
      }
      const size = request.postDataBuffer()?.length ?? 0;
      const bytes = request.postDataBuffer()?.subarray(0, 2).toString("latin1");
      const file = upload.id && drive.files.has(upload.id)
        ? drive.update(upload.id, upload.meta, bytes, size)
        : drive.create(upload.meta, bytes, size);
      return json({ id: file.id });
    }
    if (url.pathname.startsWith("/upload/drive/v3/files")) {
      if (url.searchParams.get("uploadType") === "resumable") {
        const path = `/upload-session/${++uploads}`;
        resumable.set(path, { id: id ?? undefined, meta: JSON.parse(request.postData() ?? "{}") });
        return route.fulfill({ headers: { ...CORS, Location: `https://www.googleapis.com${path}` } });
      }
      const { meta, content } = parseMultipart(request.postData() ?? "", request.headers()["content-type"]);
      const file = id ? drive.update(id, meta, content) : drive.create(meta, content);
      return json({ id: file.id, modifiedTime: file.modifiedTime });
    }
    if (url.pathname === "/drive/v3/files" && method === "GET") {
      const q = url.searchParams.get("q") ?? "";
      const kind = /key='petFolha' and value='(\w+)'/.exec(q)?.[1] ?? "";
      const month = /key='monthKey' and value='([^']+)'/.exec(q)?.[1];
      const files = drive
        .byKind(kind)
        .filter((file) => !month || file.appProperties.monthKey === month)
        .map((file) => ({ ...file, content: undefined }));
      return json({ files });
    }
    if (url.pathname === "/drive/v3/files" && method === "POST") {
      return json({ id: drive.create(JSON.parse(request.postData() ?? "{}")).id });
    }
    if (id && method === "GET") {
      const file = drive.files.get(id);
      if (!file) return json({}, 404);
      if (url.searchParams.get("alt") === "media")
        return route.fulfill({ body: file.content ?? "", contentType: "application/json", headers: CORS });
      return json({ ...file, content: undefined });
    }
    return json({ error: `não simulado: ${method} ${url.pathname}` }, 400);
  });
  return state;
}

async function seed(page: Page, local: Record<string, string> = {}) {
  await page.clock.install({ time: new Date("2026-11-23T15:00:00-03:00") });
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("drive-seeded")) return;
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    sessionStorage.setItem("drive-seeded", "1");
  }, local);
}

const localProfile = (activities: object[] = [activity], active = true) => ({
  pet_folha_profiles_v3: JSON.stringify([profile]),
  [`pet_folha_activities_v3_${profile.id}_2026-11`]: JSON.stringify(activities),
  ...(active ? { pet_folha_active_profile_id_v3: profile.id } : {}),
});
const linked = (months: Record<string, object> = {}, folderId?: string) => ({
  pet_folha_drive_sync_v1: JSON.stringify({ [SUB]: { profileId: profile.id, folderId, months } }),
});

function menu(page: Page) {
  return page.getByRole("button", { name: /menu do participante/ });
}

test("sem as variáveis do Google, nada de login aparece e a folha segue local", async ({ page }) => {
  await seed(page, localProfile());
  await mockGoogle(page, new FakeDrive(), { authenticated: false, configured: false });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Minha frequência" })).toBeVisible();
  await menu(page).click();
  await expect(page.getByRole("menuitem", { name: "Entrar com Google" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Google Drive" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Meus dados" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Drive" })).toHaveCount(0);
});

/** O menu aberto cabe na tela: sem rolagem lateral e com alvos de toque de 44 px. */
async function expectMenuFits(page: Page) {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const scroller = document.scrollingElement!;
    if (scroller.scrollWidth > scroller.clientWidth + 1) out.push(`rolagem lateral ${scroller.scrollWidth}`);
    const vw = document.documentElement.clientWidth;
    const list = document.querySelector('[role="menu"]')!.getBoundingClientRect();
    if (list.left < 0 || list.right > vw + 1) out.push(`menu fora da tela ${list.left}–${list.right}`);
    for (const item of document.querySelectorAll('[role="menu"] [role="menuitem"]')) {
      const r = item.getBoundingClientRect();
      if (r.height < 43.5) out.push(`alvo ${Math.round(r.height)} px: ${item.textContent}`);
    }
    return out;
  });
  expect(problems).toEqual([]);
}

test("menu em seções: desconectado oferece o login com o benefício", async ({ page }) => {
  await seed(page, localProfile());
  await mockGoogle(page, new FakeDrive(), { authenticated: false });
  await page.goto("/");
  await menu(page).click();
  const list = page.getByRole("menu", { name: "Menu do participante" });
  await expect(list.getByRole("group", { name: "Identidade" }).getByRole("menuitem")).toHaveText([
    "Editar identificação",
    "Trocar participante",
  ]);
  await expect(list.getByRole("group", { name: "Meus dados" }).getByRole("menuitem")).toHaveText([
    "Salvar cópia",
    "Restaurar cópia",
  ]);
  const google = list.getByRole("group", { name: "Google Drive" });
  await expect(google).toContainText("Guarde a folha na pasta PET Folha do seu Drive e abra em outro aparelho.");
  await expect(google.getByRole("menuitem")).toHaveText(["Entrar com Google"]);
  // Sair fica sozinho no fim, fora das seções.
  await expect(list.getByRole("menuitem").last()).toHaveText("Sair");
  await expect(list.getByRole("group").getByRole("menuitem", { name: "Sair", exact: true })).toHaveCount(0);
  await expect(list.getByRole("separator")).toHaveCount(3);
  await expectMenuFits(page);

  // Restaurar cópia pelo menu abre o seletor de arquivo .json.
  const chooser = page.waitForEvent("filechooser");
  await list.getByRole("menuitem", { name: "Restaurar cópia" }).click();
  expect((await chooser).isMultiple()).toBe(false);
});

test("menu em seções: conectado mostra a conta, o estado da cópia e Sair do Google", async ({ page }) => {
  const drive = new FakeDrive();
  await seed(page, { ...localProfile(), ...linked() });
  await mockGoogle(page, drive, { authenticated: true });
  await page.goto("/");
  await expect.poll(() => drive.byKind("month").length, { timeout: 10_000 }).toBe(1);
  await expect(page.getByRole("status").filter({ hasText: "Salvo no Drive" }).first()).toBeVisible();
  await menu(page).click();
  const google = page.getByRole("menu", { name: "Menu do participante" }).getByRole("group", { name: "Google Drive" });
  await expect(google).toContainText(sessionUser.email);
  await expect(google).toContainText("Salvo no Drive");
  await expect(google.getByRole("menuitem")).toHaveText(["Abrir pasta no Drive", "Sair do Google"]);
  await expect(page.getByRole("menuitem", { name: "Entrar com Google" })).toHaveCount(0);
  await expectMenuFits(page);
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem", { name: "Sair", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(google.getByRole("menuitem", { name: "Sair do Google" })).toBeFocused();
});

test("entrar com Google pelo menu vincula o perfil e envia o mês à pasta", async ({ page }) => {
  const drive = new FakeDrive();
  await seed(page, localProfile());
  await mockGoogle(page, drive, { authenticated: false });
  await page.goto("/");
  await menu(page).click();
  await page.getByRole("menuitem", { name: "Entrar com Google" }).click();
  await expect(page.getByText("Cópia no Drive ativada para Participante sintético.")).toBeVisible();
  await expect
    .poll(() => drive.byKind("month").map((file) => file.appProperties), { timeout: 10_000 })
    .toEqual([{ petFolha: "month", monthKey: "2026-11", profileId: profile.id }]);
  const [folder] = drive.byKind("root");
  expect(folder.name).toBe("PET Folha");
  const [month] = drive.byKind("month");
  expect(month.parents).toEqual([folder.id]);
  expect(JSON.parse(month.content!).activities[0].id).toBe(activity.id);
  await expect(page.getByRole("status").filter({ hasText: "Salvo no Drive" }).first()).toBeVisible();

  // Nova atividade sobe sozinha alguns segundos depois.
  await page.getByRole("button", { name: /^Editar atividade:/ }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Editar atividade" });
  await dialog.getByLabel("Descrição", { exact: true }).fill("Pauta revisada fictícia");
  await dialog.getByRole("button", { name: "Salvar alterações" }).click();
  await page.clock.runFor(4000);
  await expect
    .poll(() => JSON.parse(drive.byKind("month")[0].content!).activities[0].descricao, { timeout: 10_000 })
    .toBe("Pauta revisada fictícia");
  expect(drive.byKind("month")).toHaveLength(1);

  // Sair do Google mantém a folha neste navegador.
  await menu(page).click();
  await page.getByRole("menuitem", { name: "Sair do Google" }).click();
  await expect(page.getByText("Você saiu da conta Google. A folha continua neste navegador.")).toBeVisible();
  await expect(page.getByText("Reunião sintética do GAT").filter({ visible: true }).first()).toBeVisible();
});

test("outro aparelho traz as folhas do Drive pela tela de entrada", async ({ page }) => {
  const drive = new FakeDrive();
  const folder = drive.create({ name: "PET Folha", appProperties: { petFolha: "root" } });
  drive.create(
    { name: "copia.json", parents: [folder.id], appProperties: { petFolha: "month", monthKey: "2026-11", profileId: profile.id } },
    monthCopy("2026-11", [activity]),
  );
  await seed(page);
  await mockGoogle(page, drive, { authenticated: true });
  await page.goto("/");
  await expect(page.getByText("pessoa@exemplo.invalid")).toBeVisible();
  await page.getByRole("button", { name: "Trazer minhas folhas do Drive" }).click();
  await expect(page.getByRole("heading", { name: "Minha frequência" })).toBeVisible();
  await expect(page.getByText("Reunião sintética do GAT").filter({ visible: true }).first()).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("pet_folha_profiles_v3") ?? "[]"));
  expect(stored.map((item: { id: string }) => item.id)).toEqual([profile.id]);
  await expect(page.getByRole("status").filter({ hasText: "Drive" }).first()).toBeVisible();
});

test("mês editado aqui e em outro aparelho abre o conflito e guarda a versão descartada", async ({ page }) => {
  const drive = new FakeDrive();
  const folder = drive.create({ name: "PET Folha", appProperties: { petFolha: "root" } });
  const remote = drive.create(
    { name: "copia.json", parents: [folder.id], appProperties: { petFolha: "month", monthKey: "2026-11", profileId: profile.id } },
    monthCopy("2026-11", [activity]),
  );
  const second = { ...activity, id: "a2", date: "2026-11-12", description: "Oficina sintética" };
  await seed(page, {
    ...localProfile([activity, second]),
    ...linked({ "2026-11": { fileId: remote.id, remoteModified: "2026-11-01T00:00:00.000Z", dirty: true } }, folder.id),
  });
  await mockGoogle(page, drive, { authenticated: true });
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Novembro/2026 mudou em dois lugares" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("2 atividades · 3h")).toBeVisible();
  expect(JSON.parse(drive.files.get(remote.id)!.content!).activities).toHaveLength(1);
  await dialog.getByRole("button", { name: "Continuar com este aparelho" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => drive.byKind("conflict").length).toBe(1);
  expect(JSON.parse(drive.byKind("conflict")[0].content!).activities).toHaveLength(1);
  await expect.poll(() => JSON.parse(drive.files.get(remote.id)!.content!).activities.length).toBe(2);
});

test("edição feita enquanto o app consulta o Drive é enviada logo depois", async ({ page }) => {
  const drive = new FakeDrive();
  await seed(page, { ...localProfile(), ...linked() });
  await mockGoogle(page, drive, { authenticated: true });
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "Salvo no Drive" }).first()).toBeVisible({ timeout: 10_000 });

  // Voltar à aba depois de um minuto consulta o Drive; a resposta fica presa.
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const isMonthList = (url: URL) => url.pathname === "/drive/v3/files" && (url.searchParams.get("q") ?? "").includes("'month'");
  await page.route(isMonthList, async (route) => { await held; await route.fallback(); });
  await page.clock.runFor(61_000);
  const listing = page.waitForRequest((request) => isMonthList(new URL(request.url())));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await listing;

  await page.getByRole("button", { name: /^Editar atividade:/ }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Editar atividade" });
  await dialog.getByLabel("Descrição", { exact: true }).fill("Editada durante a consulta");
  await dialog.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(dialog).toBeHidden();
  await page.clock.runFor(4000);
  release();
  await expect
    .poll(async () => {
      await page.clock.runFor(1000);
      return JSON.parse(drive.byKind("month")[0].content!).activities[0].descricao;
    }, { timeout: 10_000 })
    .toBe("Editada durante a consulta");
});

test("salvar folha no Drive sobe o .docx e repete no mesmo arquivo", async ({ page }) => {
  const drive = new FakeDrive();
  await seed(page, { ...localProfile(), ...linked() });
  const google = await mockGoogle(page, drive, { authenticated: true });
  await page.goto("/");
  await expect.poll(() => drive.byKind("month").length, { timeout: 10_000 }).toBe(1);
  await page.getByRole("button", { name: "Folha oficial" }).click();
  const more = page.getByRole("button", { name: "Salvar e enviar", exact: true });
  const save = page.getByRole("menuitem", { name: "Salvar folha no Drive" });

  google.rejectNextDocx = true;
  await more.click();
  await save.click();
  const failure = page.getByRole("dialog", { name: "Não foi possível salvar no Drive" });
  await expect(failure).toBeVisible();
  await failure.getByRole("button").first().click();
  expect(drive.byKind("sheetDocx")).toHaveLength(0);

  await more.click();
  await save.click();
  await expect(more).toHaveText("Salvar e enviar");
  await more.click();
  const open = page.getByRole("menuitem", { name: "Abrir folha no Drive" });
  await expect(open).toBeVisible();
  const [docx] = drive.byKind("sheetDocx");
  expect(docx.content).toBe("PK");
  expect(docx.mimeType).toBe(DOCX_MIME);
  expect(docx.name).toBe("folha-pet-sd-participante-sintetico-2026-11.docx");
  expect(docx.appProperties).toEqual({ petFolha: "sheetDocx", monthKey: "2026-11", profileId: profile.id });
  await expect(open).toHaveAttribute("href", `https://drive.google.com/file/d/${docx.id}/view`);

  await expect(open).toHaveAttribute("target", "_blank");
  const firstModified = docx.modifiedTime;
  await save.click();
  await expect.poll(() => drive.byKind("sheetDocx")[0].modifiedTime).not.toBe(firstModified);
  expect(drive.byKind("sheetDocx").map((file) => file.id)).toEqual([docx.id]);
  expect(drive.byKind("month")).toHaveLength(1);
});

test("erro na volta do login vira aviso e sai da URL", async ({ page }) => {
  await seed(page, localProfile());
  await mockGoogle(page, new FakeDrive(), { authenticated: false });
  await page.goto("/?login=erro&motivo=negado#conteudo");
  await expect(page.getByText("A entrada com Google foi cancelada. Sua folha continua neste navegador.")).toBeVisible();
  await expect(page).toHaveURL(/\/#conteudo$/);
});

test("página de privacidade explica o escopo drive.file e como revogar", async ({ page }) => {
  await page.goto("/privacidade");
  await expect(page.getByRole("heading", { name: "Privacidade", level: 1 })).toBeVisible();
  await expect(page.getByText("drive.file", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "myaccount.google.com/permissions" })).toHaveAttribute(
    "href",
    "https://myaccount.google.com/permissions",
  );
  for (const heading of ["Quem é responsável", "Quais dados o app usa e para quê", "Onde os dados ficam", "Compartilhamento", "Por quanto tempo e como apagar", "Seus direitos (LGPD)"])
    await expect(page.getByRole("heading", { name: heading, level: 2 })).toBeVisible();
  const contact = page.getByRole("link", { name: "petsaudedigital.ufg.gat1@gmail.com" }).first();
  await expect(contact).toHaveAttribute("href", "mailto:petsaudedigital.ufg.gat1@gmail.com");
  await expect(page.getByText("Atualizada em 17 de dezembro de 2026.")).toBeVisible();
});

test("conectado no celular: estado do Drive numa linha própria e Salvar · Restaurar · Concluir alinhados", async ({ page }) => {
  await seed(page, { ...localProfile(), ...linked() });
  await mockGoogle(page, new FakeDrive(), { authenticated: true });
  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const status = page.locator(".backup-tools > .sync-status");
    await expect(status).toContainText("Salvo no Drive", { timeout: 10_000 });
    const layout = await page.evaluate(() => {
      const box = (el: Element) => el.getBoundingClientRect();
      const status = box(document.querySelector(".backup-tools > .sync-status")!);
      const buttons = [...document.querySelectorAll(".backup-tools > button")].map(box);
      const scroller = document.scrollingElement!;
      return {
        overflow: scroller.scrollWidth - scroller.clientWidth,
        statusHeight: status.height,
        statusBottom: status.bottom,
        tops: buttons.map((b) => Math.round(b.top)),
        heights: buttons.map((b) => Math.round(b.height)),
      };
    });
    expect(layout.overflow, `${width} px`).toBeLessThanOrEqual(1);
    // Uma linha só (alvo de 44 px), sem espremer o texto.
    expect(layout.statusHeight, `${width} px`).toBeLessThanOrEqual(48);
    expect(new Set(layout.tops).size, `${width} px: botões na mesma linha`).toBe(1);
    expect(layout.heights.every((h) => h >= 44 && h <= 56), `${width} px: ${layout.heights}`).toBe(true);
    if (width < 768) expect(layout.statusBottom).toBeLessThanOrEqual(layout.tops[0] + 1);
  }
  // Menu aberto no estado conectado: cabe na tela e mostra Sair com a nota.
  await page.setViewportSize({ width: 360, height: 740 });
  await menu(page).click();
  await expectMenuFits(page);
  await expect(page.getByText("Fecha o participante; os dados ficam neste navegador.")).toBeVisible();
});
