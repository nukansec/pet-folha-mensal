import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_OAUTH_FLOW_COOKIE,
  GOOGLE_SESSION_COOKIE,
  GOOGLE_SESSION_MAX_AGE_SECONDS
} from '@/lib/google-auth';

// Utilidades compartilhadas pelas rotas /api/google/*. Não é rota (não se chama route.ts).

export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0'
};

export function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

// Só caminhos internos fixos: começa com "/" e não com "//" ou "/\" (que o
// navegador trataria como outro host). O Location relativo dispensa montar a
// URL a partir do cabeçalho Host.
function isInternalPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\');
}

export function redirect(path: string) {
  if (!isInternalPath(path)) throw new Error('Redirecionamento interno inválido.');
  return new NextResponse(null, {
    status: 303,
    headers: { ...NO_STORE_HEADERS, Location: path }
  });
}

// Origem que o navegador usou: protocolo da URL e o Host recebido. O
// request.nextUrl do next dev troca 127.0.0.1 por localhost, e o cookie do fluxo
// não atravessa de um host para o outro. Quem usa a origem para montar o
// redirect_uri passa por callbackUriFor, que só aceita origens permitidas.
export function requestOrigin(request: NextRequest): string {
  const host = request.headers.get('host');
  if (!host) return request.nextUrl.origin;
  try {
    return new URL(`${request.nextUrl.protocol}//${host}`).origin;
  } catch {
    return request.nextUrl.origin;
  }
}

// Base em src/app/api/admin/session/route.ts, mais o Sec-Fetch-Site. Aqui é mais
// estrita: sem Origin e sem Sec-Fetch-Site (que navegadores atuais sempre
// enviam em POST), recusa. Essas rotas entregam ou revogam tokens.
export function hasValidOrigin(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;

  const origin = request.headers.get('origin');
  if (!origin) return fetchSite !== null;

  try {
    const parsed = new URL(origin).origin;
    return parsed === requestOrigin(request) || parsed === request.nextUrl.origin;
  } catch {
    return false;
  }
}

// Secure em produção; em desenvolvimento o app roda em http://localhost.
const secure = process.env.NODE_ENV === 'production';

export function setSessionCookie(response: NextResponse, value: string) {
  response.cookies.set(GOOGLE_SESSION_COOKIE, value, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: GOOGLE_SESSION_MAX_AGE_SECONDS
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(GOOGLE_SESSION_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0
  });
}

// O cookie do fluxo OAuth só precisa chegar ao callback.
const OAUTH_FLOW_COOKIE_PATH = '/api/google';

export function setOAuthFlowCookie(response: NextResponse, value: string, maxAge: number) {
  response.cookies.set(GOOGLE_OAUTH_FLOW_COOKIE, value, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: OAUTH_FLOW_COOKIE_PATH,
    maxAge
  });
}

export function clearOAuthFlowCookie(response: NextResponse) {
  response.cookies.set(GOOGLE_OAUTH_FLOW_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: OAUTH_FLOW_COOKIE_PATH,
    maxAge: 0
  });
}
