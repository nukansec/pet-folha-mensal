"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CloudAlert, CloudCheck, CloudOff, CloudUpload, RefreshCw } from "lucide-react";
import { PROGRAM } from "@/config/program";
import { GOOGLE_LOGIN_URL } from "@/lib/google-session";
import type { DriveSync } from "@/lib/use-drive-sync";

export function relativeTime(iso: string | undefined, now: number) {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export type SyncStatusProps = Pick<DriveSync, "status" | "pending" | "lastSynced" | "error" | "flush">;

/**
 * Estado da cópia no Drive, ao lado de "Salvar cópia". Só aparece com o perfil
 * vinculado a uma conta Google; o .json continua disponível como antes.
 */
export function SyncStatus({ sync }: { sync: SyncStatusProps }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const { status, pending, lastSynced } = sync;

  if (status === "reauth")
    return (
      <span className="sync-status" data-state="reauth" role="status">
        <CloudAlert size={17} aria-hidden="true" />
        <span>Cópia no Drive parada</span>
        <a className="sync-action" href={GOOGLE_LOGIN_URL}>
          Entrar de novo
        </a>
      </span>
    );

  const saved = lastSynced
    ? `Salvo no Drive · ${relativeTime(lastSynced, now)}`
    : `Drive conectado (${PROGRAM.drive.folderName})`;
  const labels: Record<string, { icon: ReactNode; text: string }> = {
    syncing: { icon: <CloudUpload size={17} aria-hidden="true" />, text: "Enviando para o Drive…" },
    pending: {
      icon: <CloudUpload size={17} aria-hidden="true" />,
      text: pending ? "Alterações aguardando envio" : "Enviando para o Drive…",
    },
    offline: {
      icon: <CloudOff size={17} aria-hidden="true" />,
      text: pending
        ? `Sem conexão · ${pending} ${pending === 1 ? "mês vai" : "meses vão"} quando voltar`
        : "Sem conexão",
    },
    error: { icon: <CloudAlert size={17} aria-hidden="true" />, text: "Falha na cópia do Drive" },
    saved: { icon: <CloudCheck size={17} aria-hidden="true" />, text: saved },
    idle: { icon: <CloudCheck size={17} aria-hidden="true" />, text: saved },
  };
  const { icon, text } = labels[status] ?? labels.idle;
  return (
    <span
      className="sync-status"
      data-state={status}
      role="status"
      title={status === "error" ? sync.error : undefined}
    >
      {icon}
      <span>{text}</span>
      {status === "error" && (
        <button
          type="button"
          className="sync-action"
          aria-label="Tentar enviar de novo"
          title={sync.error || "Tentar enviar de novo"}
          onClick={() => void sync.flush()}
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
