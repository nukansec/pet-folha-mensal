// Cópia mensal no Google Drive do próprio participante (ADR 0004). Escopo
// drive.file: o app só enxerga os arquivos que ele mesmo criou. O navegador
// continua sendo a fonte do dia a dia (local-first); este módulo envia os meses
// alterados e traz os mais novos, sem nunca sobrescrever em silêncio.
// Base: src/lib/drive-sync.ts do projeto original (commits 87a38e7 e 6468c01),
// adaptado ao formato de cópia deste fork e à folha em .docx.
import { PROGRAM } from "@/config/program";
import type { UserProfile } from "@/types";
import { fileSlug } from "./download";
import { getAccessToken, GoogleAuthError } from "./google-session";
import { applyMonthBackup, createMonthBackup } from "./month-backup";
import { getMonthYearLabel } from "./pet-calculator";
import type { RestoreResult } from "./storage";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const MULTIPART_LIMIT = 5 * 1024 * 1024;
/** Estado da cópia por conta Google (sub). Chave nova: não altera os dados _v3. */
export const DRIVE_STATE_KEY = "pet_folha_drive_sync_v1";
/** IDs reservados para a folha .docx, para repetir o envio sem duplicar arquivo. */
export const DOCX_IDS_KEY = "pet_folha_drive_docx_ids_v1";
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
/**
 * Igual a DOCX_MIME de docx-export.ts, repetido aqui para não puxar o fflate
 * para o pacote inicial (a página carrega docx-export só ao gerar a folha).
 * verify-ui confere que os dois são iguais.
 */
export const DRIVE_DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const docxUploads = new Set<string>();

export interface MonthSyncState {
  fileId?: string;
  remoteModified?: string;
  dirty?: boolean;
  /** Muda a cada edição: detecta alteração feita durante um envio. */
  editRevision?: string;
  syncedAt?: string;
}
export interface AccountState {
  /** Perfil local vinculado a esta conta neste navegador. */
  profileId?: string;
  folderId?: string;
  months: Record<string, MonthSyncState>;
}
export interface RemoteMonth {
  fileId: string;
  monthKey: string;
  profileId: string;
  modifiedTime: string;
  name: string;
}

export class DriveConflictError extends Error {
  constructor(public monthKey: string, public remote: RemoteMonth) {
    super(`${getMonthYearLabel(monthKey)} mudou em outro aparelho.`);
    this.name = "DriveConflictError";
  }
}

export class DriveDuplicateError extends Error {
  constructor(public monthKey: string) {
    super(
      `Há mais de uma cópia de ${getMonthYearLabel(monthKey)} na pasta ${PROGRAM.drive.folderName}. Mantenha só uma no Drive para voltar a sincronizar este mês.`,
    );
    this.name = "DriveDuplicateError";
  }
}

export class DriveRequestError extends Error {
  constructor(public status: number) {
    super(`O Google Drive recusou a operação (${status}).`);
    this.name = "DriveRequestError";
  }
}

// ---------- Estado local (por conta Google) ----------

function readAll(): Record<string, AccountState> {
  try {
    const parsed = JSON.parse(localStorage.getItem(DRIVE_STATE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
export function account(sub: string): AccountState {
  const state = readAll()[sub];
  const months = state?.months && typeof state.months === "object" ? state.months : {};
  return {
    profileId: typeof state?.profileId === "string" ? state.profileId : undefined,
    folderId: typeof state?.folderId === "string" ? state.folderId : undefined,
    months,
  };
}
function writeAccount(sub: string, update: (state: AccountState) => AccountState) {
  const all = readAll();
  all[sub] = update(account(sub));
  localStorage.setItem(DRIVE_STATE_KEY, JSON.stringify(all));
}
function setMonth(sub: string, monthKey: string, patch: MonthSyncState) {
  writeAccount(sub, (state) => ({
    ...state,
    months: { ...state.months, [monthKey]: { ...state.months[monthKey], ...patch } },
  }));
}
function newRevision() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function linkedProfileId(sub: string): string | undefined {
  return account(sub).profileId;
}

/** Vincula um perfil local à conta. Trocar de perfil zera o estado dos meses. */
export function linkProfile(sub: string, profileId: string) {
  writeAccount(sub, (state) =>
    state.profileId === profileId ? state : { folderId: state.folderId, profileId, months: {} },
  );
}

export function markMonthDirty(sub: string, monthKey: string) {
  setMonth(sub, monthKey, { dirty: true, editRevision: newRevision() });
}

/**
 * Marca o mês como alterado em toda conta vinculada ao perfil, com ou sem
 * sessão ativa: edição feita sem conexão também sobe quando a sessão voltar, e
 * o mês sujo nunca é sobrescrito por uma versão do Drive.
 */
export function markProfileMonthDirty(profileId: string, monthKey: string): boolean {
  let marked = false;
  for (const [sub, state] of Object.entries(readAll())) {
    if (state?.profileId !== profileId) continue;
    markMonthDirty(sub, monthKey);
    marked = true;
  }
  return marked;
}

/** Meses com dados locais nunca sincronizados são enviados (ou viram conflito), nunca sobrescritos. */
export function trackUnsyncedMonths(sub: string, months: string[]) {
  const known = account(sub).months;
  for (const month of months) if (!known[month]) markMonthDirty(sub, month);
}
export function pendingMonths(sub: string): string[] {
  return Object.entries(account(sub).months)
    .filter(([, month]) => month.dirty)
    .map(([key]) => key)
    .sort();
}
export function lastSyncedAt(sub: string): string | undefined {
  return Object.values(account(sub).months)
    .map((month) => month.syncedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
}

// ---------- Drive REST ----------

async function drive(path: string, init: RequestInit = {}, base = API): Promise<Response> {
  const token = await getAccessToken();
  const response = await fetch(base + path, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new GoogleAuthError();
  if (!response.ok) throw new DriveRequestError(response.status);
  return response;
}

/**
 * URL de sessão do upload resumable (cabeçalho Location). Só aceita o host da
 * API do Google: o conteúdo da folha nunca é enviado a outro endereço.
 */
export function uploadSessionUrl(location: string | null): string {
  if (!location) throw new Error("O Google Drive não abriu o envio do arquivo.");
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    throw new Error("O Google Drive respondeu com um endereço de envio inválido.");
  }
  if (url.protocol !== "https:" || url.hostname !== "www.googleapis.com")
    throw new Error("O Google Drive respondeu com um endereço de envio inesperado.");
  return url.toString();
}

/** Literal da linguagem de busca do Drive, com \ e ' escapados. */
export const quote = (value: string) => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

async function ensureFolder(sub: string): Promise<string> {
  const known = account(sub).folderId;
  if (known) {
    const meta = await drive(`/files/${encodeURIComponent(known)}?fields=id,trashed`)
      .then((r) => r.json())
      .catch((error) => {
        if (error instanceof GoogleAuthError) throw error;
        return null;
      });
    if (meta && !meta.trashed) return known;
  }
  const q = `mimeType=${quote(FOLDER_MIME)} and appProperties has { key='petFolha' and value='root' } and trashed=false`;
  const found = await drive(`/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`).then((r) => r.json());
  let folderId: string | undefined = found.files?.[0]?.id;
  if (!folderId) {
    const created = await drive("/files?fields=id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: PROGRAM.drive.folderName,
        mimeType: FOLDER_MIME,
        appProperties: { petFolha: "root" },
      }),
    }).then((r) => r.json());
    folderId = created.id;
  }
  if (!folderId) throw new Error("O Google Drive não criou a pasta da cópia.");
  const id = folderId;
  writeAccount(sub, (state) => ({ ...state, folderId: id }));
  return id;
}

export function driveFolderUrl(sub: string): string {
  const folderId = account(sub).folderId;
  return folderId
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`
    : "https://drive.google.com/drive/my-drive";
}

interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
  trashed?: boolean;
  appProperties?: Record<string, string>;
}
function toRemote(file: DriveFile): RemoteMonth {
  return {
    fileId: file.id,
    name: file.name,
    modifiedTime: file.modifiedTime,
    monthKey: file.appProperties?.monthKey ?? "",
    profileId: file.appProperties?.profileId ?? "",
  };
}

/** Cópias mensais na conta (todas as páginas), do perfil informado ou de todos. */
export async function listRemoteMonths(profileId?: string): Promise<RemoteMonth[]> {
  const q = `appProperties has { key='petFolha' and value='month' } and trashed=false`;
  const files: DriveFile[] = [];
  let pageToken = "";
  for (let page = 0; page < 20; page++) {
    const data = await drive(
      `/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,modifiedTime,appProperties)&pageSize=100&orderBy=name${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
    ).then((r) => r.json());
    files.push(...(Array.isArray(data.files) ? data.files : []));
    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : "";
    if (!pageToken) break;
  }
  return files
    .map(toRemote)
    .filter((file) => MONTH_KEY.test(file.monthKey) && file.profileId && (!profileId || file.profileId === profileId))
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

async function remoteMonthFor(profileId: string, monthKey: string): Promise<RemoteMonth | null> {
  const matches = (await listRemoteMonths(profileId)).filter((file) => file.monthKey === monthKey);
  if (matches.length > 1) throw new DriveDuplicateError(monthKey);
  return matches[0] ?? null;
}

async function upload(
  method: "POST" | "PATCH",
  fileId: string | undefined,
  metadata: Record<string, unknown>,
  body: string,
): Promise<{ id: string; modifiedTime: string }> {
  const target = `/files${fileId ? `/${encodeURIComponent(fileId)}` : ""}`;
  const fields = "fields=id,modifiedTime";
  const bytes = new Blob([body], { type: "application/json" });
  if (bytes.size <= MULTIPART_LIMIT) {
    const boundary = `petfolha${newRevision().replace(/-/g, "")}`;
    const multipart = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
      bytes,
      `\r\n--${boundary}--`,
    ]);
    return drive(
      `${target}?uploadType=multipart&${fields}`,
      { method, headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body: multipart },
      UPLOAD,
    ).then((r) => r.json());
  }
  const session = await drive(
    `${target}?uploadType=resumable&${fields}`,
    {
      method,
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "application/json",
        "X-Upload-Content-Length": String(bytes.size),
      },
      body: JSON.stringify(metadata),
    },
    UPLOAD,
  );
  const location = uploadSessionUrl(session.headers.get("Location"));
  const response = await fetch(location, { method: "PUT", body: bytes });
  if (!response.ok) throw new Error(`O envio para o Google Drive falhou (${response.status}).`);
  return response.json();
}

function monthFileName(user: UserProfile, monthKey: string, suffix = "") {
  return `copia-${fileSlug(PROGRAM.acronym)}-${fileSlug(user.name)}-${monthKey}${suffix}.json`;
}

async function remoteMeta(fileId: string): Promise<RemoteMonth | null> {
  const response = await drive(
    `/files/${encodeURIComponent(fileId)}?fields=id,name,modifiedTime,trashed,appProperties`,
  ).catch((error) => {
    if (error instanceof GoogleAuthError) throw error;
    return null;
  });
  if (!response) return null;
  const meta = (await response.json()) as DriveFile;
  return meta.trashed ? null : toRemote(meta);
}

function requireLinked(sub: string, user: UserProfile) {
  if (account(sub).profileId !== user.id)
    throw new Error("Este perfil não está vinculado à conta Google neste navegador.");
}

/**
 * Envia um mês ao Drive. Lança DriveConflictError quando a cópia do Drive mudou
 * desde a última sincronização deste navegador, salvo com `force` (a pessoa já
 * escolheu ficar com este aparelho e a outra versão foi guardada).
 */
export async function pushMonth(sub: string, user: UserProfile, monthKey: string, force = false): Promise<void> {
  if (!MONTH_KEY.test(monthKey)) throw new Error("Mês inválido.");
  requireLinked(sub, user);
  const folderId = await ensureFolder(sub);
  const state = account(sub).months[monthKey] ?? {};
  let fileId = state.fileId;
  let current = fileId ? await remoteMeta(fileId) : null;
  if (current && (current.profileId !== user.id || current.monthKey !== monthKey)) current = null;
  if (!current) {
    // Outro aparelho pode ter criado o arquivo do mês depois da última sincronização.
    current = await remoteMonthFor(user.id, monthKey);
    fileId = current?.fileId;
  }
  if (current && !force && current.modifiedTime !== state.remoteModified)
    throw new DriveConflictError(monthKey, current);
  const editRevision = account(sub).months[monthKey]?.editRevision;
  const json = await createMonthBackup(user, monthKey);
  const metadata: Record<string, unknown> = {
    name: monthFileName(user, monthKey),
    mimeType: "application/json",
    appProperties: { petFolha: "month", monthKey, profileId: user.id },
  };
  if (!fileId) metadata.parents = [folderId];
  const saved = await upload(fileId ? "PATCH" : "POST", fileId, metadata, json);
  const changedDuringUpload = account(sub).months[monthKey]?.editRevision !== editRevision;
  setMonth(sub, monthKey, {
    fileId: saved.id,
    remoteModified: saved.modifiedTime,
    dirty: changedDuringUpload,
    syncedAt: new Date().toISOString(),
  });
}

/** Baixa um mês do Drive e grava neste navegador, se ele não mudou aqui nesse meio-tempo. */
export async function pullMonth(sub: string, remote: RemoteMonth, force = false): Promise<RestoreResult & { skipped?: boolean }> {
  const json = await drive(`/files/${encodeURIComponent(remote.fileId)}?alt=media`).then((r) => r.text());
  // Uma edição feita durante o download ou a leitura da cópia vence: vira conflito.
  const editedHere = () => !force && Boolean(account(sub).months[remote.monthKey]?.dirty);
  const result = await applyMonthBackup(
    json,
    { profileId: remote.profileId, monthKey: remote.monthKey },
    () => !editedHere(),
  );
  if (!result.success && editedHere()) return { ...result, skipped: true };
  if (result.success)
    setMonth(sub, remote.monthKey, {
      fileId: remote.fileId,
      remoteModified: remote.modifiedTime,
      dirty: false,
      syncedAt: new Date().toISOString(),
    });
  return result;
}

export interface PullOutcome {
  updated: string[];
  conflicts: RemoteMonth[];
  duplicates: string[];
  failed: string[];
}

/**
 * Traz os meses do perfil vinculado que mudaram em outro aparelho. Mês editado
 * aqui também volta como conflito em vez de ser sobrescrito.
 */
export async function pullNewerMonths(sub: string): Promise<PullOutcome> {
  const outcome: PullOutcome = { updated: [], conflicts: [], duplicates: [], failed: [] };
  const profileId = account(sub).profileId;
  if (!profileId) return outcome;
  const remotes = await listRemoteMonths(profileId);
  const byMonth = new Map<string, RemoteMonth[]>();
  for (const remote of remotes) byMonth.set(remote.monthKey, [...(byMonth.get(remote.monthKey) ?? []), remote]);
  for (const [monthKey, files] of byMonth) {
    if (files.length > 1) {
      outcome.duplicates.push(monthKey);
      continue;
    }
    const [remote] = files;
    const local = account(sub).months[monthKey];
    if (local?.remoteModified === remote.modifiedTime && local.fileId === remote.fileId) continue;
    if (local?.dirty) {
      outcome.conflicts.push(remote);
      continue;
    }
    const result = await pullMonth(sub, remote);
    if (result.success) outcome.updated.push(monthKey);
    else if (result.skipped) outcome.conflicts.push(remote);
    else outcome.failed.push(monthKey);
  }
  return outcome;
}

/**
 * Perfil com cópias no Drive (o do arquivo alterado por último), para abrir a
 * folha num navegador novo. null quando a pasta não tem cópias de mês.
 */
export async function latestRemoteProfile(): Promise<string | null> {
  const remotes = await listRemoteMonths();
  if (!remotes.length) return null;
  return [...remotes].sort((a, b) => a.modifiedTime.localeCompare(b.modifiedTime)).at(-1)!.profileId;
}

/** Perfis (ids) que já têm cópia de mês nesta conta. */
export async function remoteProfileIds(): Promise<string[]> {
  return [...new Set((await listRemoteMonths()).map((remote) => remote.profileId))];
}

/** Guarda a versão que a pessoa não escolheu: um conflito nunca apaga dados. */
export async function keepConflictCopy(
  sub: string,
  user: UserProfile,
  monthKey: string,
  source: "device" | RemoteMonth,
): Promise<void> {
  requireLinked(sub, user);
  const folderId = await ensureFolder(sub);
  const json =
    source === "device"
      ? await createMonthBackup(user, monthKey)
      : await drive(`/files/${encodeURIComponent(source.fileId)}?alt=media`).then((r) => r.text());
  const stamp = new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "h");
  await upload(
    "POST",
    undefined,
    {
      name: monthFileName(user, monthKey, `-conflito-${stamp}`),
      mimeType: "application/json",
      parents: [folderId],
      appProperties: { petFolha: "conflict", monthKey, profileId: user.id },
    },
    json,
  );
}

function readReserved(): Record<string, string> {
  try {
    const reserved = JSON.parse(localStorage.getItem(DOCX_IDS_KEY) ?? "{}");
    return reserved && typeof reserved === "object" && !Array.isArray(reserved) ? reserved : {};
  } catch {
    return {};
  }
}

/**
 * Salva a folha .docx do mês na pasta, separada da cópia editável (.json). O
 * mês precisa estar sincronizado; o arquivo é sempre o mesmo (ID reservado e
 * guardado neste navegador), então repetir o envio atualiza em vez de duplicar.
 */
export async function saveSheetDocx(
  sub: string,
  user: UserProfile,
  monthKey: string,
  docx: Blob,
  name: string,
  stillCurrent: () => boolean,
): Promise<{ id: string; url: string }> {
  if (!MONTH_KEY.test(monthKey) || docx.type !== DRIVE_DOCX_MIME)
    throw new Error("Não foi possível identificar a folha para salvar no Drive.");
  requireLinked(sub, user);
  const lock = `${sub}:${user.id}:${monthKey}`;
  const appProperties = { petFolha: "sheetDocx", monthKey, profileId: user.id };
  const ensureCurrent = () => {
    if (!stillCurrent() || account(sub).months[monthKey]?.dirty)
      throw new Error("A folha mudou durante o preparo. Tente salvar de novo.");
  };
  if (docxUploads.has(lock)) throw new Error("Esta folha já está sendo salva.");
  docxUploads.add(lock);
  try {
    const folderId = await ensureFolder(sub);
    const properties = Object.entries(appProperties).map(
      ([key, value]) => `appProperties has { key=${quote(key)} and value=${quote(value)} }`,
    );
    const query = [`${quote(folderId)} in parents`, ...properties, "trashed=false"].join(" and ");
    const found = await drive(`/files?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=100`).then((r) => r.json());
    if (found.files?.length > 1)
      throw new Error(
        `Há mais de uma folha deste mês na pasta ${PROGRAM.drive.folderName}. Confira os arquivos no Drive antes de salvar de novo.`,
      );

    const remote = await remoteMonthFor(user.id, monthKey);
    const state = account(sub).months[monthKey];
    if (
      state?.dirty ||
      (remote && (remote.fileId !== state?.fileId || remote.modifiedTime !== state.remoteModified)) ||
      (!remote && state?.fileId)
    )
      throw new Error("A cópia do mês precisa estar em dia antes de salvar a folha. Aguarde o envio e tente de novo.");
    ensureCurrent();

    const reserved = readReserved();
    let fileId: string | undefined = found.files?.[0]?.id;
    const existing = Boolean(fileId);
    if (!fileId) {
      fileId = reserved[lock];
      if (!fileId) {
        const generated = await drive("/files/generateIds?count=1&space=drive&type=files").then((r) => r.json());
        fileId = generated.ids?.[0];
        if (!fileId) throw new Error("O Google Drive não reservou o arquivo. Tente de novo.");
        reserved[lock] = fileId;
        localStorage.setItem(DOCX_IDS_KEY, JSON.stringify(reserved));
      }
    }
    const id = fileId;
    ensureCurrent();

    const metadata = existing
      ? { name, appProperties }
      : { id, name, mimeType: DRIVE_DOCX_MIME, parents: [folderId], appProperties };
    const startUpload = (path: string, method: "POST" | "PATCH", data: object) =>
      drive(
        path,
        {
          method,
          headers: {
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": DRIVE_DOCX_MIME,
            "X-Upload-Content-Length": String(docx.size),
          },
          body: JSON.stringify(data),
        },
        UPLOAD,
      );
    const target = `/files${existing ? `/${encodeURIComponent(id)}` : ""}?uploadType=resumable&fields=id`;
    let response: Response;
    try {
      response = await startUpload(target, existing ? "PATCH" : "POST", metadata);
    } catch (error) {
      // 409: o ID reservado já virou arquivo numa tentativa anterior que caiu no meio.
      if (existing || !(error instanceof DriveRequestError) || error.status !== 409) throw error;
      const saved = await drive(`/files/${encodeURIComponent(id)}?fields=id,trashed,parents,appProperties`).then((r) => r.json());
      if (
        saved.trashed ||
        !saved.parents?.includes(folderId) ||
        !Object.entries(appProperties).every(([key, value]) => saved.appProperties?.[key] === value)
      )
        throw error;
      ensureCurrent();
      response = await startUpload(`/files/${encodeURIComponent(id)}?uploadType=resumable&fields=id`, "PATCH", { name, appProperties });
    }
    const location = uploadSessionUrl(response.headers.get("Location"));
    ensureCurrent();
    const sent = await fetch(location, { method: "PUT", headers: { "Content-Type": DRIVE_DOCX_MIME }, body: docx });
    if (!sent.ok) throw new Error(`O envio da folha para o Google Drive falhou (${sent.status}). Tente de novo.`);
    const saved = await sent.json();
    if (typeof saved.id !== "string" || !saved.id) throw new Error("O Google Drive não confirmou o salvamento da folha.");
    return { id: saved.id, url: `https://drive.google.com/file/d/${encodeURIComponent(saved.id)}/view` };
  } finally {
    docxUploads.delete(lock);
  }
}

/** Cópia do estado da conta, para desfazer um vínculo que não deu certo. */
export function snapshotAccount(sub: string): AccountState {
  return account(sub);
}
export function restoreAccount(sub: string, state: AccountState) {
  writeAccount(sub, () => state);
}
