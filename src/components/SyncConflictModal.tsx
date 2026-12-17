"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { PROGRAM } from "@/config/program";
import { getMonthYearLabel, pluralize } from "@/lib/pet-calculator";
import type { SyncConflict } from "@/lib/use-drive-sync";
import { Modal } from "./Modal";

interface Props {
  conflict: SyncConflict;
  /** Resumo do mês neste navegador (atividades e CH já formatada). */
  local: { activities: number; duration: string };
  busy: boolean;
  onResolve: (keep: "device" | "drive") => void;
}

/**
 * O mesmo mês mudou aqui e em outro aparelho. Não há escolha silenciosa: a
 * pessoa decide qual versão continua e a outra fica guardada na pasta do Drive
 * como cópia de conflito. Sem botão de fechar: a cópia daquele mês fica parada
 * até a escolha (os outros meses seguem).
 */
export function SyncConflictModal({ conflict, local, busy, onResolve }: Props) {
  const [keep, setKeep] = useState<"device" | "drive">("device");
  const month = getMonthYearLabel(conflict.monthKey);
  const remoteDate = new Date(conflict.remote.modifiedTime).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const options = [
    {
      value: "device" as const,
      title: "Este aparelho",
      detail: `${pluralize(local.activities, "atividade", "atividades")} · ${local.duration}`,
    },
    { value: "drive" as const, title: "Google Drive", detail: `Alterado em ${remoteDate} em outro aparelho` },
  ];
  const title = `${month} mudou em dois lugares`;
  return (
    <Modal isOpen label={title} onClose={() => undefined}>
      <section className="conclusion-panel sync-conflict">
        <div className="form-panel-heading">
          <div>
            <h2>{title}</h2>
            <p className="access-hint">
              Este mês foi editado aqui e em outro aparelho antes de sincronizar. Escolha qual versão continua.
            </p>
          </div>
        </div>
        <fieldset disabled={busy}>
          <legend className="sr-only">Versão que continua</legend>
          {options.map((option) => (
            <label key={option.value} className="sync-conflict-option" data-selected={keep === option.value}>
              <input
                type="radio"
                name="sync-conflict"
                value={option.value}
                checked={keep === option.value}
                onChange={() => setKeep(option.value)}
              />
              <span>
                <strong>{option.title}</strong>
                <small>{option.detail}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="access-hint sync-conflict-note">
          <Info size={18} aria-hidden="true" />
          A outra versão não é apagada: fica na pasta {PROGRAM.drive.folderName} do seu Drive como cópia de conflito.
        </p>
        <div className="dialog-actions">
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            aria-busy={busy}
            onClick={() => onResolve(keep)}
          >
            {busy
              ? "Guardando as duas versões…"
              : keep === "device"
                ? "Continuar com este aparelho"
                : "Continuar com a do Drive"}
          </button>
        </div>
      </section>
    </Modal>
  );
}
