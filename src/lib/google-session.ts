// Lado do navegador das rotas /api/google/* (Fase 1, ADR 0003). O refresh token
// nunca chega à página: fica selado num cookie HttpOnly e o servidor entrega só
// access tokens curtos para a Drive API.

export interface GoogleSession {
  /** false quando o servidor não tem as variáveis do Google: o app segue só local. */
  configured: boolean;
  authenticated: boolean;
  sub?: string;
  email?: string;
  name?: string;
  picture?: string;
  /** Não foi possível consultar a sessão (sem conexão ou erro do servidor). */
  unreachable?: boolean;
}

export class GoogleAuthError extends Error {
  constructor(message = "Entre de novo com o Google para continuar a cópia no Drive.") {
    super(message);
    this.name = "GoogleAuthError";
  }
}

export const GOOGLE_LOGIN_URL = "/api/google/login";

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);

export async function fetchGoogleSession(): Promise<GoogleSession> {
  try {
    const response = await fetch("/api/google/session", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status === 404) return { configured: false, authenticated: false };
    if (!response.ok) return { configured: true, authenticated: false, unreachable: true };
    const data = (await response.json()) as Record<string, unknown>;
    const authenticated = data.authenticated === true && Boolean(text(data.sub));
    return {
      configured: data.configured === true,
      authenticated,
      sub: authenticated ? text(data.sub) : undefined,
      email: authenticated ? text(data.email) : undefined,
      name: authenticated ? text(data.name) : undefined,
      picture: authenticated ? text(data.picture) : undefined,
    };
  } catch {
    return { configured: true, authenticated: false, unreachable: true };
  }
}

let cached: { token: string; expiresAt: number } | null = null;
let pending: Promise<string> | null = null;

/** Access token da Drive API, renovado pelo servidor pouco antes de expirar. */
export function getAccessToken(): Promise<string> {
  if (cached && cached.expiresAt - Date.now() > 60_000) return Promise.resolve(cached.token);
  pending ??= (async () => {
    try {
      const response = await fetch("/api/google/token", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401 || response.status === 403) {
        cached = null;
        throw new GoogleAuthError();
      }
      if (!response.ok) throw new Error("Não foi possível falar com o servidor agora.");
      const data = (await response.json()) as { accessToken?: unknown; expiresAt?: unknown };
      const expiresAt = Number(data.expiresAt);
      if (typeof data.accessToken !== "string" || !data.accessToken || !Number.isFinite(expiresAt))
        throw new Error("Resposta inválida do servidor.");
      // Aceita segundos ou milissegundos desde a época.
      cached = { token: data.accessToken, expiresAt: expiresAt < 1e12 ? expiresAt * 1000 : expiresAt };
      return cached.token;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

export function forgetAccessToken() {
  cached = null;
}

/**
 * Sai da conta: o servidor apaga o cookie e revoga o refresh token no Google.
 * Devolve false quando a revogação não foi confirmada (a pessoa deve remover o
 * acesso na página de permissões da conta Google).
 */
export async function logoutGoogle(): Promise<boolean> {
  forgetAccessToken();
  try {
    const response = await fetch("/api/google/logout", { method: "POST", credentials: "same-origin" });
    if (!response.ok) return false;
    const data = (await response.json()) as { revoked?: unknown };
    return data.revoked === true;
  } catch {
    return false;
  }
}
