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

/** Texto curto do estado da cópia no Drive (barra e menu do participante). */
export function syncStatusText(sync: Pick<DriveSync, "status" | "pending" | "lastSynced">, now: number): string {
  const { status, pending, lastSynced } = sync;
  if (status === "reauth") return "Cópia no Drive parada";
  const saved = lastSynced
    ? `Salvo no Drive · ${relativeTime(lastSynced, now)}`
    : `Drive conectado (${PROGRAM.drive.folderName})`;
  switch (status) {
    case "syncing":
      return "Enviando para o Drive…";
    case "pending":
      return pending ? "Alterações aguardando envio" : "Enviando para o Drive…";
    case "offline":
      return pending
        ? `Sem conexão · ${pending} ${pending === 1 ? "mês vai" : "meses vão"} quando voltar`
        : "Sem conexão";
    case "error":
      return "Falha na cópia do Drive";
    default:
      return saved;
  }
}

const ICONS: Record<string, ReactNode> = {
  syncing: <CloudUpload size={17} aria-hidden="true" />,
  pending: <CloudUpload size={17} aria-hidden="true" />,
  offline: <CloudOff size={17} aria-hidden="true" />,
  error: <CloudAlert size={17} aria-hidden="true" />,
};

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
  const { status } = sync;

  if (status === "reauth")
    return (
      <span className="sync-status" data-state="reauth" role="status">
        <CloudAlert size={17} aria-hidden="true" />
        <span title={syncStatusText(sync, now)}>{syncStatusText(sync, now)}</span>
        <a className="sync-action" href={GOOGLE_LOGIN_URL}>
          Entrar de novo
        </a>
      </span>
    );

  const icon = ICONS[status] ?? <CloudCheck size={17} aria-hidden="true" />;
  const text = syncStatusText(sync, now);
  return (
    <span
      className="sync-status"
      data-state={status}
      role="status"
      title={status === "error" ? sync.error : undefined}
    >
      {icon}
      <span title={text}>{text}</span>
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
