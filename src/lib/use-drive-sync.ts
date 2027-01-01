"use client";

// Liga a página à cópia no Drive: envia os meses alterados alguns segundos
// depois de cada mudança, traz os mais novos ao abrir e ao voltar para a aba e
// abre o conflito quando o mesmo mês mudou aqui e em outro aparelho.
// Base: src/lib/use-drive-sync.ts do projeto original (commits 87a38e7 e c7630a7).
import { useCallback, useEffect, useRef, useState } from "react";
import type { UserProfile } from "@/types";
import { GoogleAuthError } from "./google-session";
import {
  DriveConflictError,
  DriveDuplicateError,
  keepConflictCopy,
  lastSyncedAt,
  markMonthDirty,
  pendingMonths,
  pullMonth,
  pullNewerMonths,
  pushMonth,
  trackUnsyncedMonths,
  type RemoteMonth,
} from "./drive-sync";
import { listProfileMonths } from "./storage";

export type SyncStatus = "idle" | "saved" | "syncing" | "pending" | "offline" | "reauth" | "error";
export interface SyncConflict {
  monthKey: string;
  remote: RemoteMonth;
}

export const PUSH_DELAY_MS = 3000;
const PULL_INTERVAL_MS = 60_000;

interface Options {
  /** Sessão Google ativa e perfil aberto vinculado a ela neste navegador. */
  enabled: boolean;
  sub?: string;
  user: UserProfile | null;
  /** Chamado depois que meses vindos do Drive foram gravados neste navegador. */
  onRemoteApplied: (months: string[]) => void;
}

export function useDriveSync({ enabled, sub, user, onRemoteApplied }: Options) {
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [pending, setPending] = useState(0);
  const [lastSynced, setLastSynced] = useState<string>();
  const [conflict, setConflict] = useState<SyncConflict | null>(null);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState("");
  const userRef = useRef(user);
  const appliedRef = useRef(onRemoteApplied);
  const conflictRef = useRef(conflict);
  const running = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastPull = useRef(0);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    userRef.current = user;
    appliedRef.current = onRemoteApplied;
    conflictRef.current = conflict;
  });
  const active = enabled && Boolean(sub) && Boolean(user);
  const profileId = user?.id;

  const refreshCounts = useCallback(() => {
    if (!sub) return;
    setPending(pendingMonths(sub).length);
    setLastSynced(lastSyncedAt(sub));
  }, [sub]);

  const fail = useCallback((caught: unknown) => {
    if (caught instanceof DriveConflictError) {
      setConflict({ monthKey: caught.monthKey, remote: caught.remote });
      setStatus("pending");
    } else if (caught instanceof GoogleAuthError) setStatus("reauth");
    else if (typeof navigator !== "undefined" && !navigator.onLine) setStatus("offline");
    else {
      setStatus("error");
      setError(caught instanceof Error ? caught.message : "Falha ao falar com o Google Drive.");
    }
  }, []);

  const flush = useCallback(async () => {
    if (!active || !sub) return;
    if (running.current) {
      again.current = true;
      return;
    }
    if (!navigator.onLine) {
      setStatus("offline");
      refreshCounts();
      return;
    }
    running.current = true;
    setStatus("syncing");
    try {
      for (const month of pendingMonths(sub)) {
        if (conflictRef.current?.monthKey === month || !userRef.current) continue;
        await pushMonth(sub, userRef.current, month);
      }
      setError("");
      setStatus(pendingMonths(sub).length ? "pending" : "saved");
    } catch (caught) {
      fail(caught);
    } finally {
      running.current = false;
      refreshCounts();
      if (again.current) {
        again.current = false;
        timer.current = setTimeout(() => void flushRef.current(), 500);
      }
    }
  }, [active, sub, fail, refreshCounts]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const pull = useCallback(async () => {
    if (!active || !sub || !navigator.onLine || running.current) return;
    lastPull.current = Date.now();
    running.current = true;
    setStatus("syncing");
    try {
      const { updated, conflicts, duplicates, failed } = await pullNewerMonths(sub);
      if (updated.length) appliedRef.current(updated);
      if (conflicts[0] && !conflictRef.current)
        setConflict({ monthKey: conflicts[0].monthKey, remote: conflicts[0] });
      if (duplicates[0]) throw new DriveDuplicateError(duplicates[0]);
      if (failed.length)
        throw new Error("Uma cópia do Drive não pôde ser lida. Os registros deste navegador não foram alterados.");
      setError("");
      setStatus(pendingMonths(sub).length ? "pending" : "saved");
    } catch (caught) {
      fail(caught);
    } finally {
      running.current = false;
      refreshCounts();
      // Uma edição feita durante a consulta pediu um envio que não pôde começar.
      if (again.current) {
        again.current = false;
        timer.current = setTimeout(() => void flushRef.current(), 500);
      }
    }
  }, [active, sub, fail, refreshCounts]);

  /** Marca o mês como alterado e envia alguns segundos depois. */
  const schedule = useCallback(
    (monthKey: string, alreadyMarked = false) => {
      if (!active || !sub) return;
      if (!alreadyMarked) {
        try {
          markMonthDirty(sub, monthKey);
        } catch {
          // Sem armazenamento para o estado: a próxima abertura reenvia (trackUnsyncedMonths).
        }
      }
      refreshCounts();
      setStatus(navigator.onLine ? "pending" : "offline");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flushRef.current(), PUSH_DELAY_MS);
    },
    [active, sub, refreshCounts],
  );

  useEffect(() => {
    if (!active || !sub || !profileId) return;
    try {
      trackUnsyncedMonths(sub, listProfileMonths(profileId));
    } catch {
      // Sem armazenamento: o envio falha adiante com a mensagem de erro.
    }
    let cancelled = false;
    void (async () => {
      await pull();
      if (!cancelled) await flushRef.current();
    })();
    const online = () => void flushRef.current();
    const offline = () => setStatus("offline");
    const visibility = () => {
      if (document.visibilityState === "hidden") void flushRef.current();
      else if (Date.now() - lastPull.current > PULL_INTERVAL_MS) void pull();
    };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [active, sub, profileId, pull]);

  const resolveConflict = useCallback(
    async (keep: "device" | "drive") => {
      const current = conflictRef.current;
      if (!current || !sub || !userRef.current || resolving) return false;
      setResolving(true);
      try {
        if (keep === "device") {
          await keepConflictCopy(sub, userRef.current, current.monthKey, current.remote);
          await pushMonth(sub, userRef.current, current.monthKey, true);
        } else {
          await keepConflictCopy(sub, userRef.current, current.monthKey, "device");
          const result = await pullMonth(sub, current.remote, true);
          if (!result.success) throw new Error(result.error ?? "Não foi possível trazer a versão do Drive.");
          appliedRef.current([current.monthKey]);
        }
        setConflict(null);
        conflictRef.current = null;
        refreshCounts();
        void flushRef.current();
        return true;
      } catch (caught) {
        fail(caught);
        return false;
      } finally {
        setResolving(false);
      }
    },
    [sub, resolving, fail, refreshCounts],
  );

  return { status, pending, lastSynced, conflict, resolving, error, schedule, flush, pull, resolveConflict };
}

export type DriveSync = ReturnType<typeof useDriveSync>;
