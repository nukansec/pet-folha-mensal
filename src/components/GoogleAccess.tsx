"use client";

import { CloudDownload, LogIn, LogOut } from "lucide-react";
import { PROGRAM } from "@/config/program";
import { GOOGLE_LOGIN_URL, type GoogleSession } from "@/lib/google-session";

interface Props {
  session: GoogleSession | null;
  busy: boolean;
  /** Mensagem do último "Trazer do Drive" (nada encontrado, erro…). */
  message?: string;
  onRestore: () => void;
  onLogout: () => void;
}

/**
 * Cartão opcional na entrada: entrar com o Google e trazer as folhas da pasta
 * do Drive para este navegador. Sem as variáveis do Google no servidor
 * (session.configured = false), não aparece e o app segue só local.
 */
export function GoogleAccess({ session, busy, message, onRestore, onLogout }: Props) {
  if (!session?.configured) return null;
  const folder = PROGRAM.drive.folderName;
  return (
    <section className="google-access" aria-labelledby="google-access-title">
      <h3 id="google-access-title">Cópia no Google Drive (opcional)</h3>
      {session.authenticated ? (
        <>
          <p className="access-hint">
            Conectado como <strong>{session.email ?? session.name ?? "conta Google"}</strong>. Já usou o app em
            outro aparelho? Traga as folhas da pasta {folder} do seu Drive para este navegador.
          </p>
          <div className="google-access-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              aria-busy={busy}
              onClick={onRestore}
            >
              <CloudDownload size={17} aria-hidden="true" />
              {busy ? "Buscando no Drive…" : "Trazer minhas folhas do Drive"}
            </button>
            <button type="button" className="secondary-button" disabled={busy} onClick={onLogout}>
              <LogOut size={17} aria-hidden="true" />
              Sair do Google
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="access-hint">
            Entre com o Google para guardar uma cópia de cada mês na pasta {folder} do seu próprio Drive e
            continuar em outro aparelho. Sem login, tudo continua funcionando só neste navegador.
          </p>
          <div className="google-access-actions">
            <a className="secondary-button" href={GOOGLE_LOGIN_URL}>
              <LogIn size={17} aria-hidden="true" />
              Entrar com Google
            </a>
            <a className="google-access-link" href="/privacidade">
              Privacidade
            </a>
          </div>
        </>
      )}
      {message && (
        <p className="access-hint" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
