"use client";

// Base: src/components/UpdateNotice.tsx do projeto original (commit a368265).
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

const BUILD_VERSION = process.env.NEXT_PUBLIC_BUILD_VERSION ?? "dev";
const FIRST_CHECK_MS = 15_000;
const CHECK_EVERY_MS = 30 * 60_000;
const MIN_GAP_MS = 5 * 60_000;

/**
 * Abas abertas há dias continuam rodando a versão que carregaram (celulares
 * raramente recarregam). Quando o site é publicado de novo, oferece atualizar.
 * Não recarrega sozinho: um formulário pela metade seria perdido.
 */
export function UpdateNotice() {
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const lastCheck = useRef(0);

  useEffect(() => {
    if (BUILD_VERSION === "dev") return;
    let active = true;
    async function check() {
      if (Date.now() - lastCheck.current < MIN_GAP_MS) return;
      lastCheck.current = Date.now();
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const { version } = (await response.json()) as { version?: string };
        if (active && version && version !== "dev" && version !== BUILD_VERSION) setAvailable(true);
      } catch {
        // Sem conexão: confere de novo mais tarde.
      }
    }
    const first = setTimeout(() => void check(), FIRST_CHECK_MS);
    const interval = setInterval(() => void check(), CHECK_EVERY_MS);
    const visible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  if (!available || dismissed) return null;
  return (
    <div
      role="status"
      className="print:hidden fixed top-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:w-[36rem] sm:-translate-x-1/2 z-50 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-brand-text/25 bg-surface px-4 py-3 text-sm text-body shadow-[var(--page-shadow)]"
    >
      <RefreshCw className="size-4 shrink-0 text-brand-text" aria-hidden="true" />
      <p className="m-0 min-w-0 flex-[1_1_14rem]">
        Há uma versão nova do site. Salve o que estiver preenchendo e atualize; seus registros continuam aqui.
      </p>
      <div className="ml-auto flex gap-2">
        <button type="button" className="secondary-button" onClick={() => setDismissed(true)}>
          Agora não
        </button>
        <button type="button" className="primary-button" onClick={() => window.location.reload()}>
          Atualizar
        </button>
      </div>
    </div>
  );
}
