import type { UserProfile } from "@/types";
import { decodeAttachments, encodeAttachments, listAttachments } from "./attachments";
import { restoreWithAttachments } from "./attachment-backup";
import {
  applyUserData,
  exportUserData,
  inspectUserData,
  restoreFailure,
  type RestoreResult,
} from "./storage";

/**
 * Cópia de um mês (formato 1.3, o mesmo de "Salvar cópia") usada pela cópia no
 * Drive. Comprovantes só entram quando existem: sem o campo, quem restaura
 * preserva os comprovantes que já tem (a comprovação está desligada e nenhum
 * aparelho deve apagar os de outro por receber uma lista vazia).
 */
export async function createMonthBackup(user: UserProfile, monthKey: string): Promise<string> {
  const items = await listAttachments({ profileId: user.id, monthKey }).catch(() => []);
  return exportUserData(user, monthKey, items.length ? await encodeAttachments(items) : undefined);
}

/**
 * Confere e grava uma cópia de mês neste navegador. Só aceita cópia de um mês
 * (não a 1.4 do perfil inteiro) e, com expectedProfileId, só do perfil
 * vinculado: um arquivo trocado no Drive não sobrescreve outro participante.
 * canWrite é conferido logo antes de gravar: decodificar comprovantes demora, e
 * a pessoa pode editar o mês nesse meio-tempo.
 */
export async function applyMonthBackup(
  json: string,
  expected: { profileId?: string; monthKey?: string } = {},
  canWrite?: () => boolean,
): Promise<RestoreResult> {
  const preview = inspectUserData(json);
  if (!preview.success || !preview.user || !preview.monthKey) return preview;
  if (
    preview.months?.length !== 1 ||
    (expected.profileId && preview.user.id !== expected.profileId) ||
    (expected.monthKey && preview.monthKey !== expected.monthKey)
  )
    return restoreFailure("INVALID_BACKUP");
  const month = preview.months[0];
  if (!month.attachmentData)
    return canWrite && !canWrite() ? restoreFailure("STORAGE_FAILED") : applyUserData(preview);
  let attachments;
  try {
    attachments = await decodeAttachments(month.attachmentData);
  } catch {
    return restoreFailure("INVALID_BACKUP");
  }
  return restoreWithAttachments(preview, { [month.monthKey]: attachments }, canWrite);
}
