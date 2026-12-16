import { NextRequest } from 'next/server';
import {
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_OAUTH_FLOW_COOKIE,
  GOOGLE_SESSION_COOKIE,
  exchangeAuthorizationCode,
  getCallbackUri,
  isGoogleAuthConfigured,
  newSessionAuthAt,
  openOAuthFlow,
  openSession,
  safeEqual,
  sealSession,
  verifyIdToken
} from '@/lib/google-auth';
import { clearOAuthFlowCookie, redirect, setSessionCookie } from '../http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type FailureReason = 'configuracao' | 'negado' | 'estado' | 'troca' | 'permissao';

// Toda saída do callback apaga o cookie do fluxo: state e code_verifier valem uma vez.
function fail(reason: FailureReason) {
  const response = redirect(`/?login=erro&motivo=${reason}`);
  clearOAuthFlowCookie(response);
  return response;
}

export async function GET(request: NextRequest) {
  if (!isGoogleAuthConfigured()) return fail('configuracao');

  const params = request.nextUrl.searchParams;
  const flow = openOAuthFlow(request.cookies.get(GOOGLE_OAUTH_FLOW_COOKIE)?.value);
  const state = params.get('state') ?? '';

  // O state é conferido antes de qualquer outro parâmetro (inclusive "error").
  if (!flow || !state || !safeEqual(state, flow.state)) return fail('estado');
  // Fluxo iniciado com outra origem configurada (env trocada no meio do login).
  if (flow.redirectUri !== getCallbackUri()) return fail('configuracao');
  const oauthError = params.get('error');
  if (oauthError) return fail(oauthError === 'access_denied' ? 'negado' : 'troca');

  const code = params.get('code');
  if (!code) return fail('troca');

  const tokens = await exchangeAuthorizationCode(code, flow);
  if (!tokens?.idToken) return fail('troca');

  const identity = verifyIdToken(tokens.idToken, flow.nonce);
  if (!identity) return fail('troca');

  // Na tela de consentimento a pessoa pode desmarcar o Drive.
  if (!tokens.scopes.includes(GOOGLE_DRIVE_FILE_SCOPE)) return fail('permissao');

  let refreshToken = tokens.refreshToken;
  if (!refreshToken) {
    // Novo login sem consentimento: reaproveita o refresh token da mesma conta (mesmo sub).
    const previous = openSession(request.cookies.get(GOOGLE_SESSION_COOKIE)?.value);
    if (previous && previous.sub === identity.sub) {
      refreshToken = previous.refreshToken;
    } else if (!flow.forcedConsent) {
      const response = redirect('/api/google/login?prompt=consent');
      clearOAuthFlowCookie(response);
      return response;
    } else {
      return fail('troca');
    }
  }

  const sealed = sealSession({ refreshToken, ...identity, authAt: newSessionAuthAt() });
  if (!sealed) return fail('configuracao');

  const response = redirect('/');
  clearOAuthFlowCookie(response);
  setSessionCookie(response, sealed);
  return response;
}
