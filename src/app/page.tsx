"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  UserProfile,
  Activity,
  UserRole,
  GATInfo,
} from "@/types";
import { PROGRAM } from "@/config/program";
import {
  changesActivities,
  getStoredProfiles,
  getProfilesForAccess,
  getActiveProfile,
  setActiveProfileId,
  getActivitiesForMonth,
  saveActivitiesForMonth,
  loadSampleActivitiesForUser,
  exportUserData,
  applyUserData,
  inspectUserData,
  getRestoreDiagnostic,
  type RestoreCode,
  getStoredGats,
  getStoredRoles,
  getProfileActivityHistory,
  registerProfile,
  updateUserProfileAdmin,
  deleteUserProfile,
  getProfileActivitySummary,
  listProfileMonths,
} from "@/lib/storage";
import {
  decodeAttachments,
  deleteProfileAttachments,
  encodeAttachments,
  listAttachments,
  listProfileAttachments,
  prepareAttachmentPages,
  type Attachment,
} from "@/lib/attachments";
import { buildProfileBackup, restoreWithAttachments } from "@/lib/attachment-backup";
import { fileSlug, saveBlobFile, saveJsonFile } from "@/lib/download";
import {
  fetchGoogleSession,
  GOOGLE_LOGIN_URL,
  GoogleAuthError,
  logoutGoogle,
  type GoogleSession,
} from "@/lib/google-session";
import {
  driveFolderUrl,
  latestRemoteProfile,
  linkedProfileId,
  linkProfile,
  markProfileMonthDirty,
  pullNewerMonths,
  remoteProfileIds,
  restoreAccount,
  saveSheetDocx,
  snapshotAccount,
  trackUnsyncedMonths,
} from "@/lib/drive-sync";
import { useDriveSync } from "@/lib/use-drive-sync";
import {
  calcPetHours,
  calcPetMinutes,
  formatDuration,
  sumActivityMinutes,
  sumSynchronousMinutes,
  getMonthYearLabel,
  formatDateBR,
  cleanActivityDescription,
  sortActivitiesChronologically,
  getCurrentMonth,
  PROJECT_MONTHS,
  pluralize,
  isDateAllowed,
} from "@/lib/pet-calculator";
import { Navbar } from "@/components/Navbar";
import type { ParticipantMenuGoogle } from "@/components/ParticipantMenu";
import { ProfileModal } from "@/components/ProfileModal";
import { AdminModal } from "@/components/AdminModal";
import { StatsGrid } from "@/components/StatsGrid";
import { ActivityForm } from "@/components/ActivityForm";
import { buildRecommendations } from "@/lib/recommendations";
import type { ActivityDraft } from "@/components/ActivityFields";
import { ActivityTable } from "@/components/ActivityTable";
import { EditActivityModal } from "@/components/EditActivityModal";
import { OfficialSheet } from "@/components/OfficialSheet";
import { SheetPreview } from "@/components/SheetPreview";
import { MonthlyAttachments } from "@/components/MonthlyAttachments";
import { LandingPage } from "@/components/LandingPage";
import { ExitModal } from "@/components/ExitModal";
import { FeedbackModal } from "@/components/FeedbackModal";
import { SiteFooter } from "@/components/SiteFooter";
import { HelpModal } from "@/components/Help";
import { GoogleAccess } from "@/components/GoogleAccess";
import { SyncStatus, syncStatusText } from "@/components/SyncStatus";
import { SyncConflictModal } from "@/components/SyncConflictModal";
import { ActionMenu } from "@/components/ActionMenu";
import {
  DeleteProfileModal,
  type DeleteProfileSummary,
} from "@/components/DeleteProfileModal";
import {
  Calendar,
  Download,
  ExternalLink,
  Printer,
  CheckCircle2,
  ArrowLeft,
  CloudUpload,
  FolderOpen,
  LogIn,
  LogOut,
} from "lucide-react";
import { useDialog } from "@/context/DialogContext";

/** Perfil que pediu "Entrar com Google" no menu, para vincular na volta do login. */
const DRIVE_LINK_INTENT_KEY = "pet_folha_drive_link_intent";

/** Motivo de ?login=erro&motivo=… (rotas /api/google/*) em texto para a pessoa. */
function loginErrorMessage(reason: string | null): string {
  switch (reason) {
    case "negado":
      return "A entrada com Google foi cancelada. Sua folha continua neste navegador.";
    case "permissao":
      return "Para guardar a cópia, marque a permissão do Google Drive ao entrar. Tente de novo pelo menu do participante.";
    case "estado":
      return "A entrada com Google expirou ou foi aberta em outra aba. Tente de novo.";
    case "configuracao":
      return "A entrada com Google não está disponível neste endereço. Sua folha continua funcionando neste navegador.";
    default:
      return "Não foi possível concluir a entrada com Google. Tente de novo.";
  }
}

export default function Home() {
  const { alert, confirm } = useDialog();
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  // Como a sessão termina: Concluir, Trocar participante ou Sair (menu).
  const [exitMode, setExitMode] = useState<"conclude" | "switch" | "exit">(
    "conclude",
  );
  // "switch" abre a entrada na aba Continuar, com foco na lista de perfis.
  const [entryIntent, setEntryIntent] = useState<"default" | "switch">(
    "default",
  );
  const [monthKey, setMonthKey] = useState(getCurrentMonth);
  const [ready, setReady] = useState(false);
  const [draftDirty, setDraftDirty] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [restoreIssue, setRestoreIssue] = useState<{
    code: RestoreCode;
    message: string;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const importInProgress = useRef(false);
  const [formRevision, setFormRevision] = useState(0);
  // Duplicar: cópia aberta no formulário e contador próprio na chave do
  // formulário (formRevision também remonta os comprovantes).
  const [duplicateDraft, setDuplicateDraft] = useState<ActivityDraft | null>(null);
  const [duplicateRevision, setDuplicateRevision] = useState(0);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activeTab, setActiveTab] = useState<"dashboard" | "official">(
    "dashboard",
  );
  const [showBlankTemplate, setShowBlankTemplate] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [attachmentsBusy, setAttachmentsBusy] = useState(false);
  const [preparingPrint, setPreparingPrint] = useState(false);
  const printInProgress = useRef(false);
  const adminFromUrl = useRef(false);
  const printSheetRef = useRef<HTMLDivElement>(null);
  const printAttachmentsRef = useRef<HTMLDivElement>(null);
  const clearPrintAttachments = useRef<(() => void) | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // Perfil aberto no modal de identificação a partir da entrada (Editar).
  const [entryEditing, setEntryEditing] = useState<UserProfile | null>(null);
  // Perfil em exclusão e o que será apagado (attachments null = não foi possível ler).
  const [deleting, setDeleting] = useState<{
    profile: UserProfile;
    summary: DeleteProfileSummary;
  } | null>(null);

  const activeProfileId = activeUser?.id;
  // Outra aba gravou este mês: relê, para a próxima edição daqui não sobrescrever a de lá.
  useEffect(() => {
    if (!activeProfileId) return;
    const onStorage = (event: StorageEvent) => {
      if (changesActivities(event.key, activeProfileId, monthKey))
        setActivities(getActivitiesForMonth(activeProfileId, monthKey));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [activeProfileId, monthKey]);
  useEffect(() => () => clearPrintAttachments.current?.(), [activeProfileId, monthKey, showBlankTemplate]);

  // Estados Dinâmicos de Configuração (GATs, Funções e Templates)
  const [gats, setGats] = useState<Record<string, GATInfo>>({});
  const [roles, setRoles] = useState<string[]>([]);

  // Inicialização Local-First
  useEffect(() => {
    try {
      const loadedProfiles = getStoredProfiles();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Browser records are hydrated after SSR to preserve the existing local storage contract.
      setProfiles(loadedProfiles);

      const loadedGats = getStoredGats();
      setGats(loadedGats);

      const loadedRoles = getStoredRoles();
      setRoles(loadedRoles);


      const urlParams =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      // Só na primeira leitura: o efeito roda de novo a cada troca de mês e
      // reabria a administração depois de fechada.
      if (urlParams?.get("admin") === "1" && !adminFromUrl.current) {
        adminFromUrl.current = true;
        setIsAdminModalOpen(true);
      }

      setReady(true);
      const active = getActiveProfile();
      if (active) {
        setActiveUser(active);
        const acts = getActivitiesForMonth(active.id, monthKey);
        setActivities(sortActivitiesChronologically(acts));
      } else {
        setActiveUser(null);
      }
    } catch {
      setStorageError(
        "Leitura indisponível. Permita o armazenamento neste navegador para acessar e salvar sua folha.",
      );
      setReady(true);
    }
  }, [monthKey]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // ============================================================
  // CÓPIA NO GOOGLE DRIVE (opcional; ADR 0004)
  // ============================================================
  const [googleSession, setGoogleSession] = useState<GoogleSession | null>(null);
  // Muda quando o vínculo perfil ↔ conta muda (guardado no localStorage).
  const [driveLinkRevision, setDriveLinkRevision] = useState(0);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveMessage, setDriveMessage] = useState("");
  const [loginNotice, setLoginNotice] = useState("");
  const [driveSheet, setDriveSheet] = useState<{
    profileId: string;
    monthKey: string;
    url: string;
  } | null>(null);
  const sheetScope = useRef<{ profileId?: string; monthKey: string; activities: Activity[] }>({
    monthKey,
    activities,
  });
  useEffect(() => {
    sheetScope.current = { profileId: activeUser?.id, monthKey, activities };
  }, [activeUser?.id, monthKey, activities]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    if (params.has("login")) {
      if (params.get("login") === "erro")
        // eslint-disable-next-line react-hooks/set-state-in-effect -- O aviso vem da URL de volta do login, lida uma vez.
        setLoginNotice(loginErrorMessage(params.get("motivo")));
      params.delete("login");
      params.delete("motivo");
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
      );
    }
    void fetchGoogleSession().then((session) => {
      if (!cancelled) setGoogleSession(session);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const googleSub = googleSession?.authenticated ? googleSession.sub : undefined;
  const linkedId = React.useMemo(() => {
    if (!googleSub || !ready) return undefined;
    try {
      return linkedProfileId(googleSub);
    } catch {
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- driveLinkRevision avisa que o vínculo mudou no localStorage.
  }, [googleSub, ready, driveLinkRevision]);
  const driveLinked = Boolean(googleSub && activeUser && linkedId === activeUser.id);

  const handleRemoteApplied = (months: string[]) => {
    try {
      const stored = getStoredProfiles();
      setProfiles(stored);
      if (!activeUser) return;
      const current = stored.find((profile) => profile.id === activeUser.id);
      if (current) setActiveUser(current);
      if (months.includes(monthKey)) {
        setActivities(getActivitiesForMonth(activeUser.id, monthKey));
        showToast(`${getMonthYearLabel(monthKey)} atualizado com a versão do Drive.`);
      }
    } catch {
      // A leitura volta na próxima troca de mês.
    }
  };

  const sync = useDriveSync({
    enabled: driveLinked,
    sub: googleSub,
    user: driveLinked ? activeUser : null,
    onRemoteApplied: handleRemoteApplied,
  });

  /**
   * Toda gravação de um perfil vinculado marca os meses como alterados, com ou
   * sem sessão ativa; com a cópia ligada, o envio sai alguns segundos depois.
   */
  const noteDriveChange = (profileId: string, months: string[]) => {
    let marked = false;
    try {
      for (const month of months) marked = markProfileMonthDirty(profileId, month) || marked;
    } catch {
      return;
    }
    if (marked && driveLinked && profileId === activeUser?.id)
      for (const month of months) sync.schedule(month, true);
  };

  const startGoogleLogin = () => {
    try {
      if (activeUser) sessionStorage.setItem(DRIVE_LINK_INTENT_KEY, activeUser.id);
    } catch {
      // Sem sessionStorage: depois do login, use "Ativar cópia no Drive".
    }
    window.location.assign(GOOGLE_LOGIN_URL);
  };

  /**
   * Vincula o perfil aberto à conta. Se a pasta do Drive já tem folhas de outro
   * perfil, recusa: misturar dois perfis na mesma conta poderia sobrescrever.
   */
  const linkActiveProfile = async () => {
    if (!googleSub || !activeUser || driveBusy) return;
    setDriveBusy(true);
    try {
      const others = (await remoteProfileIds()).filter((id) => id !== activeUser.id);
      if (others.length) {
        await alert({
          title: "O Drive já tem folhas de outro perfil",
          message: `A pasta ${PROGRAM.drive.folderName} desta conta Google tem folhas de outro perfil. Para não misturar, use “Trocar participante” e, na tela de entrada, “Trazer minhas folhas do Drive”.`,
          variant: "warning",
        });
        return;
      }
      linkProfile(googleSub, activeUser.id);
      setDriveLinkRevision((revision) => revision + 1);
      showToast(`Cópia no Drive ativada para ${activeUser.name}.`);
    } catch (error) {
      await alert({
        title: "Não foi possível ativar a cópia no Drive",
        message:
          error instanceof GoogleAuthError
            ? error.message
            : "Não foi possível falar com o Google Drive agora. Tente de novo.",
        variant: "warning",
      });
    } finally {
      setDriveBusy(false);
    }
  };

  // Volta do "Entrar com Google" do menu: vincula o perfil que pediu.
  useEffect(() => {
    if (!googleSub || !activeUser) return;
    let intent: string | null = null;
    try {
      intent = sessionStorage.getItem(DRIVE_LINK_INTENT_KEY);
      sessionStorage.removeItem(DRIVE_LINK_INTENT_KEY);
    } catch {
      return;
    }
    if (intent === activeUser.id && linkedId !== activeUser.id)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Vínculo pedido antes do redirecionamento do login, feito uma vez na volta.
      void linkActiveProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Roda quando a sessão ou o perfil aberto mudam.
  }, [googleSub, activeUser?.id]);

  const handleGoogleLogout = async () => {
    if (driveLinked && sync.pending > 0) {
      const proceed = await confirm({
        title: "Sair do Google?",
        message: `${pluralize(sync.pending, "mês ainda não foi enviado", "meses ainda não foram enviados")} ao Drive. Os registros continuam neste navegador e sobem quando você entrar de novo.`,
        confirmText: "Sair do Google",
        cancelText: "Continuar conectado",
        variant: "warning",
      });
      if (!proceed) return;
    }
    const revoked = await logoutGoogle();
    setGoogleSession((session) =>
      session ? { configured: session.configured, authenticated: false } : session,
    );
    setDriveSheet(null);
    setDriveMessage("");
    showToast("Você saiu da conta Google. A folha continua neste navegador.");
    if (!revoked)
      await alert({
        title: "Confira o acesso na conta Google",
        message: `Você saiu do app, mas o Google não confirmou o fim do acesso. Para garantir, remova o app em ${PROGRAM.drive.revokeUrl}.`,
        variant: "warning",
      });
  };

  /** Entrada: traz para este navegador as folhas do perfil guardado no Drive. */
  const handleRestoreFromDrive = async () => {
    if (!googleSub || driveBusy) return;
    setDriveBusy(true);
    setDriveMessage("");
    const previous = snapshotAccount(googleSub);
    try {
      const profileId = await latestRemoteProfile();
      if (!profileId) {
        setDriveMessage(
          `Ainda não há folhas na pasta ${PROGRAM.drive.folderName}. Abra ou crie seu perfil e, no menu do participante, use “Ativar cópia no Drive”.`,
        );
        return;
      }
      linkProfile(googleSub, profileId);
      // Meses já neste navegador e nunca sincronizados viram conflito, não são sobrescritos.
      trackUnsyncedMonths(googleSub, listProfileMonths(profileId));
      const outcome = await pullNewerMonths(googleSub);
      const stored = getStoredProfiles();
      const profile = stored.find((item) => item.id === profileId);
      if (!profile) {
        restoreAccount(googleSub, previous);
        setDriveMessage(
          "Não foi possível trazer a folha do Drive. Se já existe neste navegador um perfil com o mesmo nome, abra-o e use “Ativar cópia no Drive” no menu do participante.",
        );
        return;
      }
      setProfiles(stored);
      setDriveLinkRevision((revision) => revision + 1);
      handleSelectProfile(profile);
      showToast(
        outcome.conflicts.length
          ? "Folha aberta. Um mês mudou aqui e no Drive: escolha qual versão continua."
          : `Folha aberta com ${pluralize(outcome.updated.length, "mês", "meses")} do Drive.`,
      );
    } catch (error) {
      try {
        restoreAccount(googleSub, previous);
      } catch {
        // Nada a desfazer além do vínculo.
      }
      setDriveMessage(
        error instanceof GoogleAuthError
          ? "Sua sessão do Google expirou. Entre de novo."
          : "Não foi possível falar com o Google Drive agora. Tente de novo.",
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleSelectProfile = (user: UserProfile) => {
    try {
      setActiveProfileId(user.id);
      const acts = getActivitiesForMonth(user.id, monthKey);
      setActiveUser(user);
      setActivities(sortActivitiesChronologically(acts));
      setEditingActivity(null);
      setHasChanges(false);
      setDraftDirty(false);
      setStorageError("");
    } catch {
      setStorageError(
        "Não foi possível abrir o perfil. Permita o armazenamento neste navegador e tente novamente.",
      );
    }
  };

  const confirmDraft = async () => {
    if (!draftDirty) return true;
    const discard = await confirm({
      title: "Atividade ainda não adicionada",
      message:
        "Há uma atividade preenchida e ainda não adicionada. Volte e clique em Adicionar atividade, ou descarte o preenchimento para continuar.",
      confirmText: "Descartar preenchimento",
      cancelText: "Continuar editando",
      variant: "warning",
    });
    if (discard) {
      setDraftDirty(false);
      setFormRevision((revision) => revision + 1);
    }
    return discard;
  };

  const changeMonth = async (value: string) => {
    if (value === monthKey) return;
    // Sem rascunho, troca o mês no mesmo evento: o select é controlado e um
    // await aqui faria o React restaurar o valor antigo até o estado mudar.
    if (draftDirty && !(await confirmDraft())) return;
    setDraftDirty(false);
    setEditingActivity(null);
    setMonthKey(value);
  };

  /**
   * Concluir não é travado pela CH (o prazo, dia 19, pode chegar antes de o
   * mês fechar): com menos de 32 h ou de 16 h síncronas/In Loco, avisa e
   * deixa gerar a folha assim mesmo.
   */
  const openConclusion = async () => {
    if (!(await confirmDraft())) return;
    setDraftDirty(false);
    const total = sumActivityMinutes(activities);
    const sync = sumSynchronousMinutes(activities);
    const target = PROGRAM.monthlyTargetHours * 60;
    const syncTarget = PROGRAM.synchronousTargetHours * 60;
    if (total < target || sync < syncTarget) {
      const proceed = await confirm({
        title: "Folha com CH incompleta",
        message: `${formatDuration(total)} de ${PROGRAM.monthlyTargetHours} h no total e ${formatDuration(sync)} de ${PROGRAM.synchronousTargetHours} h em atividades síncronas/In Loco. Deseja gerar a folha assim mesmo?`,
        confirmText: "Gerar assim mesmo",
        cancelText: "Voltar e completar",
        variant: "warning",
      });
      if (!proceed) return;
    }
    setExitMode("conclude");
    setIsExitModalOpen(true);
  };

  const endSession = (mode: "conclude" | "switch" | "exit") => {
    setDraftDirty(false);
    setActiveTab("dashboard");
    setIsExitModalOpen(false);
    setActiveProfileId(null);
    setActiveUser(null);
    setActivities([]);
    setEditingActivity(null);
    setHasChanges(false);
    setEntryIntent(mode === "switch" ? "switch" : "default");
    if (mode !== "switch") showToast("Sessão encerrada com sucesso.");
  };

  /**
   * Trocar participante e Sair (menu do topo) seguem as proteções do
   * Concluir: rascunho no formulário pede confirmação (confirmDraft); com
   * alterações sem cópia, abre a mesma janela do Concluir, que lembra de
   * salvar a cópia sem impedir a saída.
   */
  const leaveSession = async (mode: "switch" | "exit") => {
    if (!(await confirmDraft())) return;
    setDraftDirty(false);
    if (hasChanges) {
      setExitMode(mode);
      setIsExitModalOpen(true);
      return;
    }
    endSession(mode);
  };

  const persistActivities = (next: Activity[], message: string): boolean => {
    if (!activeUser) return false;
    try {
      const sorted = sortActivitiesChronologically(next);
      saveActivitiesForMonth(activeUser.id, monthKey, sorted);
      setActivities(sorted);
      setHasChanges(true);
      noteDriveChange(activeUser.id, [monthKey]);
      setStorageError("");
      showToast(message);
      return true;
    } catch {
      setStorageError(
        "Não foi possível salvar. Verifique o espaço e as permissões do navegador. Seu preenchimento foi mantido; tente novamente.",
      );
      return false;
    }
  };

  /**
   * Grava a identificação pelo storage, que recusa nome igual ao de outro
   * perfil (normalizeName): saveProfiles desduplica por nome e, sem essa
   * checagem, um nome repetido apagaria o outro perfil.
   */
  const handleSaveProfile = (updated: UserProfile) => {
    try {
      const result = updateUserProfileAdmin(updated);
      if (!result.success) return false;
      const stored = getStoredProfiles();
      setProfiles(stored);
      const saved = stored.find((profile) => profile.id === updated.id) ?? updated;
      if (activeUser?.id === updated.id) {
        setActiveUser(saved);
        setHasChanges(true);
      }
      // A identificação vai em cada cópia de mês: todos os meses do perfil sobem.
      noteDriveChange(
        updated.id,
        Array.from(
          new Set([
            ...listProfileMonths(updated.id),
            ...(activeUser?.id === updated.id ? [monthKey] : []),
          ]),
        ),
      );
      showToast("Identificação atualizada.");
      return true;
    } catch {
      setStorageError(
        "Não foi possível salvar a identificação. Verifique o armazenamento e tente novamente.",
      );
      return false;
    }
  };

  const handleCreateNewProfile = async (
    name: string,
    gatNumber: string,
    role: UserRole,
  ) => {
    try {
      const result = registerProfile({ name, role, gatNumber });
      if (result.existingUser) {
        const user = result.existingUser;
        const resume = await confirm({
          title: "Sua folha já está neste navegador",
          message: `${user.name} · ${user.role} · GAT ${user.gatNumber}. Você pode continuar com este perfil e escolher o mês, sem precisar do arquivo anterior.`,
          confirmText: "Continuar com este perfil",
          cancelText: "Voltar",
          variant: "info",
        });
        if (resume) handleSelectProfile(user);
        return;
      }
      if (!result.success || !result.user) {
        await alert({
          title: "Confira a identificação",
          message: result.error || "Não foi possível criar o perfil.",
          variant: "warning",
        });
        return;
      }
      setProfiles(getStoredProfiles());
      handleSelectProfile(result.user);
    } catch {
      setStorageError(
        "Não foi possível guardar o perfil. Permita o armazenamento neste navegador e tente novamente.",
      );
    }
  };

  // Manipulação de Atividades (Salvar / Editar / Excluir)
  const handleSaveActivity = (
    data: Omit<Activity, "id" | "hours">,
    editingId?: string,
  ) => {
    if (!activeUser) return false;
    if (
      // Datas livres (ADR 0002): só vale a vigência, como no formulário.
      !isDateAllowed(data.date) ||
      calcPetMinutes(data.start, data.end) <= 0
    ) {
      setStorageError(
        "Confira a data e os horários: a data deve estar dentro da vigência do programa, o fim não pode ser igual ao início e uma atividade que passa da meia-noite pode durar até 12 h.",
      );
      return false;
    }
    const hours = calcPetHours(data.start, data.end);
    // Excluída em outra aba enquanto era editada aqui: volta como registro novo.
    const stillThere = activities.some((activity) => activity.id === editingId);
    const next = editingId && stillThere
      ? activities.map((activity) =>
          activity.id === editingId
            ? { ...activity, ...data, id: editingId, hours }
            : activity,
        )
      : [
          ...activities,
          {
            ...data,
            id:
              globalThis.crypto?.randomUUID?.() ??
              `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            hours,
          },
        ];
    const saved = persistActivities(
      next,
      editingId ? "Atividade atualizada." : "Atividade adicionada.",
    );
    if (saved) setEditingActivity(null);
    return saved;
  };

  const handleDuplicateActivity = async (activity: Activity) => {
    if (draftDirty && !(await confirmDraft())) return;
    setEditingActivity(null);
    setDuplicateDraft({
      date: activity.date,
      start: activity.start,
      end: activity.end,
      modality: activity.modality,
      local: activity.local ?? "",
      description: activity.description,
      descricao: activity.descricao ?? "",
    });
    setDuplicateRevision((revision) => revision + 1);
    showToast("Atividade copiada no formulário: ajuste a data e clique em Adicionar.");
  };

  const handleDeleteActivity = async (id: string) => {
    if (!activeUser) return;
    const act = activities.find((a) => a.id === id);
    const confirmed = await confirm({
      title: "Excluir atividade?",
      message: act
        ? `Deseja realmente remover o registro "${cleanActivityDescription(act.description)}" de ${formatDateBR(act.date)} (${formatDuration(calcPetMinutes(act.start, act.end))})?`
        : "Deseja realmente remover esta atividade da sua folha mensal?",
      confirmText: "Sim, excluir",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!confirmed) return;

    if (editingActivity?.id === id) {
      setEditingActivity(null);
    }
    persistActivities(
      activities.filter((activity) => activity.id !== id),
      "Atividade excluída.",
    );
  };

  const handleLoadSamples = () => {
    if (!activeUser) return;
    try {
      const samples = loadSampleActivitiesForUser(activeUser.id, monthKey);
      persistActivities(
        samples,
        "Exemplos carregados. Substitua pelos seus registros reais.",
      );
    } catch {
      setStorageError(
        "Não foi possível carregar os exemplos. Verifique o armazenamento.",
      );
    }
  };

  const handleClearMonth = () => {
    if (persistActivities([], "Atividades deste mês removidas."))
      setEditingActivity(null);
  };

  const handlePrint = async (blank = showBlankTemplate): Promise<boolean> => {
    const wrapper = printSheetRef.current;
    const proofs = printAttachmentsRef.current;
    if (!wrapper || !proofs || !activeUser || printInProgress.current || attachmentsBusy)
      return false;

    printInProgress.current = true;
    setPreparingPrint(true);
    clearPrintAttachments.current?.();
    try {
      const scope = { profileId: activeUser.id, monthKey };
      const stillCurrent = () =>
        wrapper.isConnected &&
        wrapper.dataset.profileId === scope.profileId &&
        wrapper.dataset.month === scope.monthKey &&
        wrapper.dataset.blank === String(blank);

      if (!stillCurrent()) return false;

      // Comprovação fotográfica desligada (PROGRAM.features): só a folha.
      if (!blank && PROGRAM.features.photoProof) {
        const attachments = await listAttachments(scope).catch(() => null);
        if (!attachments) {
          const proceed = await confirm({
            title: "Imprimir só a folha?",
            message: "O navegador não conseguiu ler os comprovantes deste mês. Você pode tentar novamente ou imprimir apenas a folha oficial.",
            confirmText: "Imprimir só a folha",
            cancelText: "Voltar",
            variant: "warning",
          });
          if (!proceed) return false;
        } else if (attachments.length) {
          const { images, release } = await prepareAttachmentPages(attachments);
          if (!stillCurrent()) {
            release();
            return false;
          }
          proofs.replaceChildren(...images.map((image) => {
            const page = document.createElement("div");
            page.className = "print-attachment-page";
            image.alt = "";
            page.append(image);
            return page;
          }));
          const cleanup = () => {
            proofs.replaceChildren();
            release();
            window.removeEventListener("afterprint", cleanup);
            clearPrintAttachments.current = null;
          };
          clearPrintAttachments.current = cleanup;
          window.addEventListener("afterprint", cleanup, { once: true });
        }
      }

      if (!stillCurrent()) {
        // Tira as páginas de comprovante e o listener já preparados.
        clearPrintAttachments.current?.();
        return false;
      }
      window.print();
      return true;
    } catch (error) {
      clearPrintAttachments.current?.();
      await alert({
        title: "Não foi possível preparar o PDF",
        message: error instanceof Error ? error.message : "Tente imprimir novamente.",
        variant: "warning",
      });
      return false;
    } finally {
      printInProgress.current = false;
      setPreparingPrint(false);
    }
  };

  /**
   * Folha em Word (.docx) preenchida a partir do modelo oficial, para editar
   * ou completar à mão. O zip é montado no navegador (fflate, carregado só
   * aqui); nenhum dado sai do aparelho.
   */
  const buildSheetDocx = async (user: UserProfile, month: string, items: Activity[]) => {
    const { DOCX_MIME, fillSheetDocx, sheetDocxFilename } = await import("@/lib/docx-export");
    const response = await fetch(PROGRAM.sheet.blankTemplateDocx);
    if (!response.ok) throw new Error("modelo indisponível");
    const bytes = fillSheetDocx(new Uint8Array(await response.arrayBuffer()), {
      user,
      monthLabel: getMonthYearLabel(month),
      activities: items,
    });
    return {
      mime: DOCX_MIME,
      blob: new Blob([bytes as BlobPart], { type: DOCX_MIME }),
      filename: sheetDocxFilename(fileSlug(user.name), month),
    };
  };

  const handleDownloadDocx = async (): Promise<boolean> => {
    if (!activeUser) return false;
    try {
      const { mime, blob, filename } = await buildSheetDocx(activeUser, monthKey, activities);
      const outcome = await saveBlobFile(blob, filename, {
        description: "Folha em Word (.docx)",
        mime,
        extension: ".docx",
      });
      if (outcome === "cancelled") {
        showToast("Salvamento cancelado.");
        return false;
      }
      if (outcome === "failed") throw new Error("download");
      showToast(outcome === "saved" ? "Folha em Word salva." : "Download da folha em Word iniciado.");
      return true;
    } catch {
      setStorageError(
        "Não foi possível gerar a folha em Word. Verifique a conexão (o modelo é baixado do site) e tente novamente.",
      );
      return false;
    }
  };

  /**
   * Mesma folha .docx do download, salva na pasta do Drive. Envia antes os
   * meses pendentes; se a folha mudar durante o envio, para e pede de novo.
   */
  const handleSaveDocxToDrive = async () => {
    if (!driveLinked || !googleSub || !activeUser || driveBusy) return;
    const scope = { profileId: activeUser.id, monthKey, activities };
    const stillCurrent = () =>
      sheetScope.current.profileId === scope.profileId &&
      sheetScope.current.monthKey === scope.monthKey &&
      sheetScope.current.activities === scope.activities;
    setDriveBusy(true);
    try {
      await sync.flush();
      const { blob, filename } = await buildSheetDocx(activeUser, monthKey, activities);
      const saved = await saveSheetDocx(googleSub, activeUser, monthKey, blob, filename, stillCurrent);
      setDriveSheet({ profileId: scope.profileId, monthKey: scope.monthKey, url: saved.url });
      showToast("Folha em Word salva no Drive.");
    } catch (error) {
      await alert({
        title: "Não foi possível salvar no Drive",
        message:
          error instanceof Error && error.message !== "modelo indisponível"
            ? error.message
            : "Não foi possível gerar a folha. Verifique a conexão e tente de novo.",
        variant: "warning",
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const printParticipantSheet = async () => {
    setShowBlankTemplate(false);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    return handlePrint(false);
  };

  // Exportar Backup Local em JSON
  const handleExportBackup = async (): Promise<boolean> => {
    if (!activeUser || attachmentsBusy) return false;
    let jsonString: string;
    try {
      const items = await listAttachments({ profileId: activeUser.id, monthKey });
      jsonString = exportUserData(activeUser, monthKey, await encodeAttachments(items));
    } catch {
      setStorageError(
        "Não foi possível ler os registros para criar a cópia. Verifique o armazenamento e tente novamente.",
      );
      return false;
    }
    const filename = `backup-frequencia-${fileSlug(activeUser.name)}-${monthKey}.json`;
    const outcome = await saveJsonFile(jsonString, filename);
    if (outcome === "saved") {
      setHasChanges(false);
      showToast("Cópia (.json) salva. Para PDF ou Word, use Concluir ou a aba Folha oficial.");
      return true;
    }
    if (outcome === "cancelled") {
      showToast("Salvamento cancelado.");
      return false;
    }
    if (outcome === "downloaded") {
      // Firefox, Safari e celular não têm seletor de pasta: o download é a
      // forma de salvar ali, e não deve deixar o aviso de "sem cópia" ativo.
      setHasChanges(false);
      showToast("Download da cópia (.json) iniciado. Para PDF ou Word, use Concluir ou a aba Folha oficial.");
      return true;
    }
    setStorageError(
      "O download não foi iniciado. Tente salvar a cópia novamente.",
    );
    return false;
  };

  /** Cópia do perfil inteiro (1.4), oferecida antes de excluir. */
  const handleExportProfile = async (profile: UserProfile): Promise<boolean> => {
    let json: string;
    try {
      json = await buildProfileBackup(profile);
    } catch {
      await alert({
        title: "Cópia não criada",
        message:
          "Não foi possível ler os registros ou comprovantes deste perfil. Nada foi apagado.",
        variant: "warning",
      });
      return false;
    }
    const outcome = await saveJsonFile(
      json,
      `backup-perfil-completo-${fileSlug(profile.name)}.json`,
    );
    if (outcome === "saved" || outcome === "downloaded") {
      showToast(
        outcome === "saved"
          ? "Cópia do perfil salva."
          : "Download da cópia do perfil iniciado.",
      );
      return true;
    }
    if (outcome === "cancelled") showToast("Salvamento cancelado.");
    return false;
  };

  const requestDeleteProfile = async (profile: UserProfile) => {
    const { months, activities } = getProfileActivitySummary(profile.id);
    let attachments: number | null = null;
    try {
      const stored = await listProfileAttachments(profile.id);
      attachments = Object.values(stored).reduce((total, items) => total + items.length, 0);
    } catch {
      attachments = null;
    }
    setDeleting({ profile, summary: { months, activities, attachments } });
  };

  /**
   * Exclui perfil, atividades de todos os meses e comprovantes. Comprovantes
   * primeiro: se o IndexedDB falhar, nada é apagado e o aviso explica.
   */
  const confirmDeleteProfile = async (): Promise<boolean> => {
    if (!deleting) return false;
    const { profile } = deleting;
    try {
      await deleteProfileAttachments(profile.id);
    } catch {
      await alert({
        title: "Perfil não excluído",
        message:
          "O navegador não conseguiu apagar os comprovantes deste perfil. Nada foi apagado; tente novamente.",
        variant: "warning",
      });
      return false;
    }
    try {
      deleteUserProfile(profile.id);
    } catch {
      setStorageError(
        "Os comprovantes foram apagados, mas o navegador não conseguiu apagar o perfil e as atividades. Tente excluir novamente.",
      );
      return false;
    }
    setProfiles(getStoredProfiles());
    if (activeUser?.id === profile.id) {
      setActiveUser(null);
      setActivities([]);
      setHasChanges(false);
    }
    setDeleting(null);
    showToast(`Perfil de ${profile.name} excluído.`);
    return true;
  };

  // Importar Backup Local em JSON
  const handleImportBackup = async (file: File) => {
    if (importInProgress.current) return;
    importInProgress.current = true;
    if (!(await confirmDraft())) {
      importInProgress.current = false;
      return;
    }
    setRestoring(true);
    setRestoreIssue(null);
    try {
      const content = await file.text();
      const preview = inspectUserData(content);
      if (!preview.success) {
        setRestoreIssue({ code: preview.code, message: preview.error! });
        return;
      }
      const months = preview.months ?? [];
      // Comprovantes por mês; mês sem o campo preserva os já salvos.
      let attachments: Record<string, Attachment[]> | undefined;
      try {
        for (const month of months) {
          if (!month.attachmentData) continue;
          attachments ??= {};
          attachments[month.monthKey] = await decodeAttachments(month.attachmentData);
        }
      } catch (error) {
        setRestoreIssue({
          code: "INVALID_BACKUP",
          message: error instanceof Error ? error.message : "A cópia contém comprovantes inválidos.",
        });
        return;
      }
      const existing = profiles.find(
        (profile) => profile.id === preview.user!.id,
      );
      const contents = attachments === undefined
        ? "A cópia antiga preserva os comprovantes já salvos."
        : "Comprovantes na cópia: " +
          Object.values(attachments).reduce((total, items) => total + items.length, 0) +
          ".";
      const whole = months.length > 1 || preview.months?.[0]?.monthKey !== preview.monthKey;
      const scope = whole
        ? `${pluralize(months.length, "mês", "meses")} · ${pluralize(
            months.reduce((total, month) => total + month.activities.length, 0),
            "atividade",
            "atividades",
          )}`
        : `${getMonthYearLabel(preview.monthKey!)} · ${pluralize(preview.activities!.length, "atividade", "atividades")}`;
      const replaced = whole
        ? "Os dados deste perfil nos meses da cópia serão substituídos. Os outros meses serão preservados."
        : "Os dados deste perfil e deste mês serão substituídos pela cópia. Os outros meses serão preservados.";
      const accepted = await confirm({
        title: "Restaurar esta cópia?",
        message: `${preview.user!.name} · ${scope}. ${contents} ${existing ? replaced : "O perfil e os registros desta cópia serão adicionados neste navegador."}`,
        confirmText: "Restaurar cópia",
        cancelText: "Cancelar",
        variant: "warning",
      });
      if (!accepted) return;
      const result = attachments === undefined
        ? applyUserData(preview)
        : await restoreWithAttachments(preview, attachments);
      if (!result.success) {
        setRestoreIssue({ code: result.code, message: result.error! });
        return;
      }
      setProfiles(getStoredProfiles());
      noteDriveChange(
        result.user!.id,
        (result.months ?? []).map((month) => month.monthKey),
      );
      setMonthKey(result.monthKey!);
      setActiveUser(result.user!);
      setActivities(result.activities!);
      setFormRevision((revision) => revision + 1);
      setDraftDirty(false);
      setHasChanges(false);
      setStorageError("");
      showToast("Cópia restaurada. Confira o mês e os registros.");
    } catch {
      setRestoreIssue({
        code: "STORAGE_FAILED",
        message:
          "Não foi possível ler ou abrir a cópia. Verifique o arquivo e as permissões deste navegador e tente novamente.",
      });
    } finally {
      setRestoring(false);
      importInProgress.current = false;
    }
  };

  const notices = (
    <>
      {loginNotice && (
        <div className="operation-notice" role="alert">
          <p>{loginNotice}</p>
          <button className="secondary-button" onClick={() => setLoginNotice("")}>
            Fechar aviso
          </button>
        </div>
      )}
      {driveLinked && sync.status === "error" && sync.error && (
        <div className="operation-notice" role="alert">
          <p>{sync.error}</p>
        </div>
      )}
      {storageError && (
        <div className="operation-notice" role="alert">
          <p>{storageError}</p>
        </div>
      )}
      {restoring && (
        <p className="operation-notice" role="status">
          Lendo e conferindo a cópia…
        </p>
      )}
      {restoreIssue && (
        <div className="operation-notice" role="alert">
          <strong>Não foi possível restaurar</strong>
          <p>{restoreIssue.message}</p>
          <details>
            <summary>Detalhes para suporte</summary>
            <p>
              Estes detalhes não incluem seus registros. Selecione e copie se
              precisar pedir ajuda.
            </p>
            <pre tabIndex={0}>{getRestoreDiagnostic(restoreIssue.code)}</pre>
          </details>
          <button
            className="secondary-button"
            onClick={() => setRestoreIssue(null)}
          >
            Fechar aviso
          </button>
        </div>
      )}
    </>
  );

  // Preenchimento rápido: atividades já registradas em todas as folhas do
  // perfil. `activities` entra nas dependências porque gravar muda o histórico.
  const recommendations = React.useMemo(
    () => (activeUser ? buildRecommendations(getProfileActivityHistory(activeUser.id)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- activities só sinaliza que o histórico mudou.
    [activeUser, activities],
  );

  if (!ready)
    return (
      <main className="loading-sheet" aria-busy="true">
        Abrindo sua folha…
      </main>
    );

  // Se não houver participante ativo, exibir Landing Page informativa e privada
  if (!activeUser) {
    return (
      <>
        {notices}
        <LandingPage
          profiles={getProfilesForAccess(profiles)}
          onSelectProfile={handleSelectProfile}
          initialTab={entryIntent === "switch" ? "local" : undefined}
          focusAccess={entryIntent === "switch"}
          profileSummaries={Object.fromEntries(
            profiles.map((profile) => [
              profile.id,
              getProfileActivitySummary(profile.id),
            ]),
          )}
          onEditProfile={setEntryEditing}
          onDeleteProfile={(profile) => void requestDeleteProfile(profile)}
          onLoginWithJson={handleImportBackup}
          onCreateProfile={handleCreateNewProfile}
          gats={gats}
          roles={roles}
          onOpenAdmin={() => setIsAdminModalOpen(true)}
          onOpenFeedback={() => setIsFeedbackModalOpen(true)}
          googleAccess={
            googleSession?.configured ? (
              <GoogleAccess
                session={googleSession}
                busy={driveBusy}
                message={driveMessage}
                onRestore={() => void handleRestoreFromDrive()}
                onLogout={() => void handleGoogleLogout()}
              />
            ) : undefined
          }
        />

        {entryEditing && (
          <ProfileModal
            isOpen
            onClose={() => setEntryEditing(null)}
            currentUser={entryEditing}
            allProfiles={profiles}
            gats={gats}
            roles={roles}
            onSaveProfile={handleSaveProfile}
          />
        )}

        <DeleteProfileModal
          isOpen={Boolean(deleting)}
          profile={deleting?.profile ?? null}
          summary={deleting?.summary ?? null}
          onClose={() => setDeleting(null)}
          onSaveCopy={() =>
            deleting ? handleExportProfile(deleting.profile) : Promise.resolve(false)
          }
          onConfirm={confirmDeleteProfile}
        />

        {/* Modal de configurações locais */}
        <AdminModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          profiles={profiles}
          gats={gats}
          roles={roles}
          onProfilesChange={(updated) => {
            setProfiles(updated);
          }}
          onGatsChange={(updated) => setGats(updated)}
          onRolesChange={(updated) => setRoles(updated)}
        />

        {/* Modal de Feedback & Avaliação */}
        <FeedbackModal
          isOpen={isFeedbackModalOpen}
          onClose={() => setIsFeedbackModalOpen(false)}
        />

        {/* Toast Notificação */}
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-4 right-4 left-4 sm:left-auto px-3.5 py-2 rounded-lg border border-brand-text/25 bg-surface shadow-[var(--page-shadow)] text-sm font-medium text-body z-50 flex items-center gap-2 animate-fade-in"
          >
            <CheckCircle2 className="size-3.5 text-brand-text shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  // Soma em minutos inteiros: CH exata sem erro de ponto flutuante.
  const totalMinutes = sumActivityMinutes(activities);
  const monthLabel = getMonthYearLabel(monthKey);

  // Seção Google Drive do menu do participante (só com o login configurado no servidor).
  const googleMenu: ParticipantMenuGoogle | undefined = !googleSession?.configured
    ? undefined
    : !googleSub
      ? {
          hint: `Guarde a folha na pasta ${PROGRAM.drive.folderName} do seu Drive e abra em outro aparelho.`,
          items: [{ label: "Entrar com Google", icon: <LogIn size={18} aria-hidden="true" />, action: startGoogleLogin }],
        }
      : {
          account: {
            email: googleSession.email,
            name: googleSession.name,
            status: driveLinked
              ? (now: number) => syncStatusText(sync, now)
              : () => "Cópia no Drive desativada para este participante",
          },
          items: [
          driveLinked
            ? {
                label: "Abrir pasta no Drive",
                icon: <FolderOpen size={18} aria-hidden="true" />,
                action: () => window.open(driveFolderUrl(googleSub), "_blank", "noopener,noreferrer"),
              }
            : {
                label: "Ativar cópia no Drive",
                icon: <CloudUpload size={18} aria-hidden="true" />,
                action: () => void linkActiveProfile(),
              },
          {
            label: "Sair do Google",
            icon: <LogOut size={18} aria-hidden="true" />,
            action: () => void handleGoogleLogout(),
          },
          ],
        };
  const conflictActivities = sync.conflict
    ? getActivitiesForMonth(activeUser.id, sync.conflict.monthKey)
    : [];

  return (
    <>
      <div className="screen-only dashboard-shell">
        {/* Header Superior Fixo com Blur */}
        <Navbar
          user={activeUser}
          activeTab={activeTab}
          onTabChange={async (tab) => {
            if (tab === activeTab || (await confirmDraft())) {
              setDraftDirty(false);
              setActiveTab(tab);
            }
          }}
          onOpenProfileModal={() => setIsProfileModalOpen(true)}
          hasChanges={hasChanges}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onOpenAdmin={() => setIsAdminModalOpen(true)}
          onOpenExitModal={openConclusion}
          onOpenFeedback={() => setIsFeedbackModalOpen(true)}
          onOpenHelp={() => setIsHelpOpen(true)}
          onSwitchParticipant={() => void leaveSession("switch")}
          onSignOut={() => void leaveSession("exit")}
          syncStatus={driveLinked ? <SyncStatus sync={sync} /> : undefined}
          google={googleMenu}
        />

        <main id="conteudo" className="workspace-main" data-tab={activeTab}>
          {notices}
          <div className="workspace-overview">
            <div>
              <h1>
                {activeTab === "dashboard"
                  ? "Minha frequência"
                  : "Folha oficial"}
              </h1>
              <p>
                {activeTab === "dashboard"
                  ? `GAT ${activeUser.gatNumber} · ${activeUser.gatName || gats[activeUser.gatNumber]?.name || "PET"}`
                  : "Confira os dados antes de imprimir e assinar."}
              </p>
            </div>
            <label className="workspace-month">
              <Calendar className="size-4 text-brand-text" />
              <span>Mês</span>
              <select
                aria-label="Mês da folha"
                value={monthKey}
                onChange={(e) => void changeMonth(e.target.value)}
              >
                {Array.from(new Set([...PROJECT_MONTHS, monthKey]))
                  .sort()
                  .map((month) => (
                    <option key={month} value={month}>
                      {getMonthYearLabel(month)}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          {/* ABA 1: PAINEL DE LANÇAMENTOS */}
          {activeTab === "dashboard" && (
            <div>
              <StatsGrid
                totalMinutes={totalMinutes}
                activitiesCount={activities.length}
                targetHours={PROGRAM.monthlyTargetHours}
                monthLabel={monthLabel}
                monthKey={monthKey}
                activities={activities}
              />
              <div className="frequency-workbench">
                <ActivityForm
                  key={`${activeUser.id}-${monthKey}-${formRevision}-${duplicateRevision}`}
                  monthKey={monthKey}
                  initialDraft={duplicateDraft ?? undefined}
                  onInitialDraftUsed={() => setDuplicateDraft(null)}
                  onDirtyChange={setDraftDirty}
                  onSave={handleSaveActivity}
                  recommendations={recommendations}
                />

                <ActivityTable
                  key={JSON.stringify([activeUser.id, monthKey])}
                  activities={activities}
                  totalMinutes={totalMinutes}
                  editingId={editingActivity ? editingActivity.id : null}
                  onEdit={(act) => setEditingActivity(act)}
                  onDelete={handleDeleteActivity}
                  onDuplicate={(act) => void handleDuplicateActivity(act)}
                  user={activeUser}
                  monthLabel={monthLabel}
                  onLoadSamples={handleLoadSamples}
                  onClearMonth={handleClearMonth}
                />
              </div>
              <div className="review-next">
                <p>
                  {PROGRAM.links.activityForm && (
                    <>
                      Registre também as atividades no{" "}
                      <a target="_blank" rel="noopener noreferrer" href={PROGRAM.links.activityForm}>
                        formulário do {PROGRAM.acronym}
                      </a>
                      .{" "}
                    </>
                  )}
                  Terminou? Confira a folha antes de imprimir. {PROGRAM.deadline.label}
                </p>
                <button
                  className="primary-button"
                  onClick={async () => {
                    if (await confirmDraft()) {
                      setDraftDirty(false);
                      setActiveTab("official");
                    }
                  }}
                >
                  Conferir folha <ArrowLeft className="rotate-180" size={18} />
                </button>
              </div>
            </div>
          )}

          {/* ABA 2: FOLHA OFICIAL (PRÉVIA CARTA PAISAGEM) */}
          {activeTab === "official" && (
            <div className="space-y-4 animate-fade-in">
              <div className="sheet-toolbar">
                {/* Controle segmentado: Minha folha | Modelo em branco */}
                <div className="sheet-mode-tabs" role="group" aria-label="Tipo de folha">
                  <button
                    type="button"
                    onClick={() => setShowBlankTemplate(false)}
                    className="sheet-mode-option"
                    aria-pressed={!showBlankTemplate}
                  >
                    Minha folha
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBlankTemplate(true)}
                    className="sheet-mode-option"
                    aria-pressed={showBlankTemplate}
                  >
                    Modelo em branco
                  </button>
                </div>

                {/* Um só botão primário (Imprimir). Downloads, Drive e assinatura
                    ficam num menu, para a barra caber numa linha no desktop e
                    não virar uma pilha de botões no celular; Voltar é discreto. */}
                <div className="sheet-actions">
                  <button
                    onClick={() => void handlePrint()}
                    disabled={preparingPrint || attachmentsBusy}
                    aria-busy={preparingPrint}
                    className="primary-button sheet-print"
                    title="Imprimir ou salvar em PDF (na janela de impressão, escolha Salvar como PDF)"
                  >
                    <Printer size={18} aria-hidden="true" />
                    <span>{preparingPrint ? "Preparando…" : "Imprimir"}</span>
                  </button>
                  <ActionMenu
                    key={showBlankTemplate ? "blank" : "sheet"}
                    className="sheet-more"
                    label={showBlankTemplate ? "Baixar modelo" : "Salvar e enviar"}
                    icon={<Download size={16} aria-hidden="true" />}
                    busy={driveBusy}
                    busyLabel="Salvando no Drive…"
                    items={
                      showBlankTemplate
                        ? [
                            {
                              label: "Baixar .docx",
                              icon: <Download size={18} aria-hidden="true" />,
                              href: PROGRAM.sheet.blankTemplateDocx,
                              download: true,
                              title: "Baixar o modelo em branco (Word)",
                            },
                            {
                              label: "Baixar PDF",
                              icon: <Download size={18} aria-hidden="true" />,
                              href: PROGRAM.sheet.blankTemplatePdf,
                              download: true,
                              title: "Baixar o modelo em branco (PDF)",
                            },
                          ]
                        : [
                            {
                              label: "Baixar .docx",
                              icon: <Download size={18} aria-hidden="true" />,
                              onSelect: () => void handleDownloadDocx(),
                              title: "Baixar esta folha preenchida em Word, para editar ou completar à mão",
                            },
                            ...(driveLinked
                              ? [
                                  {
                                    label: "Salvar folha no Drive",
                                    icon: <CloudUpload size={18} aria-hidden="true" />,
                                    onSelect: () => void handleSaveDocxToDrive(),
                                    disabled: driveBusy,
                                    title: `Salvar esta folha em Word na pasta ${PROGRAM.drive.folderName} do seu Google Drive`,
                                  },
                                ]
                              : []),
                            ...(driveLinked &&
                            driveSheet?.profileId === activeUser.id &&
                            driveSheet.monthKey === monthKey
                              ? [
                                  {
                                    label: "Abrir folha no Drive",
                                    icon: <ExternalLink size={18} aria-hidden="true" />,
                                    href: driveSheet.url,
                                    external: true,
                                    title: "Abrir a folha salva no Google Drive (nova aba)",
                                  },
                                ]
                              : []),
                            {
                              label: "Assinar no gov.br",
                              icon: <ExternalLink size={18} aria-hidden="true" />,
                              href: PROGRAM.links.govSignature,
                              external: true,
                              title: "Assinatura eletrônica gratuita do gov.br (abre em nova aba)",
                            },
                          ]
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab("dashboard")}
                    className="sheet-back"
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    Voltar
                  </button>
                </div>
                <p className="sheet-hint">
                  {/* "Microsoft Print to PDF" e outras impressoras do sistema
                      giram a página deitada para caber no papel em pé; o
                      destino interno do navegador respeita a página do app. */}
                  Para o PDF, em <strong>Destino</strong> escolha{" "}
                  <strong>Salvar como PDF</strong>: a folha sai em Carta deitada,
                  como o modelo. Não use “Microsoft Print to PDF”, que gira a
                  folha. Em Mais definições, desmarque{" "}
                  <strong>Cabeçalhos e rodapés</strong>.
                </p>
              </div>

              <SheetPreview>
                <OfficialSheet
                  user={activeUser}
                  monthLabel={monthLabel}
                  activities={activities}
                  totalMinutes={totalMinutes}
                  isBlankTemplate={showBlankTemplate}
                />
              </SheetPreview>
              {!showBlankTemplate && PROGRAM.features.photoProof && (
                <MonthlyAttachments
                  key={JSON.stringify([activeUser.id, monthKey, formRevision])}
                  profileId={activeUser.id}
                  monthKey={monthKey}
                  busy={attachmentsBusy || preparingPrint}
                  onBusyChange={setAttachmentsBusy}
                  onChange={() => setHasChanges(true)}
                />
              )}
            </div>
          )}

          {/* Modal de Identificação do Participante */}
          <ProfileModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            currentUser={activeUser}
            allProfiles={profiles}
            gats={gats}
            roles={roles}
            onSaveProfile={handleSaveProfile}
          />

          {/* Modal Dedicado de Edição de Atividade */}
          <EditActivityModal
            isOpen={Boolean(editingActivity)}
            onClose={() => setEditingActivity(null)}
            activity={editingActivity}
            onSave={handleSaveActivity}
            recommendations={recommendations}
            monthKey={monthKey}
          />

          {/* Modal de configurações locais */}
          <AdminModal
            isOpen={isAdminModalOpen}
            onClose={() => setIsAdminModalOpen(false)}
            profiles={profiles}
            gats={gats}
            roles={roles}
              onProfilesChange={(updated) => {
              setProfiles(updated);
              if (!activeUser) return;
              // Perfil ativo editado: a tela e a folha usam os dados novos.
              const current = updated.find((p) => p.id === activeUser.id);
              if (current) setActiveUser(current);
              else if (updated.length > 0) handleSelectProfile(updated[0]);
              // Perfil ativo excluído e nenhum outro: encerra a sessão em vez
              // de seguir gravando atividades de um perfil que não existe.
              else endSession("exit");
            }}
            onGatsChange={(updated) => setGats(updated)}
            onRolesChange={(updated) => setRoles(updated)}
            />

          {/* Modal de Saída / Backup Obrigatório */}
          <ExitModal
            isOpen={isExitModalOpen}
            onClose={() => setIsExitModalOpen(false)}
            onConfirmExit={() => endSession(exitMode)}
            leaveLabel={
              exitMode === "switch"
                ? "Trocar participante"
                : exitMode === "exit"
                  ? "Sair"
                  : undefined
            }
            onDownloadJson={handleExportBackup}
            onDownloadPdf={printParticipantSheet}
            onDownloadDocx={handleDownloadDocx}
            hoursStatus={
              exitMode !== "conclude"
                ? undefined
                : totalMinutes >= PROGRAM.monthlyTargetHours * 60 &&
                    sumSynchronousMinutes(activities) >= PROGRAM.synchronousTargetHours * 60
                  ? `CH completa: ${PROGRAM.monthlyTargetHours} h no mês, com ${PROGRAM.synchronousTargetHours} h síncronas/In Loco.`
                  : "CH incompleta: a folha será gerada assim mesmo."
            }
            userName={activeUser.name}
            hasChanges={hasChanges}
          />

          {/* Modal de Feedback & Avaliação */}
          <FeedbackModal
            isOpen={isFeedbackModalOpen}
            onClose={() => setIsFeedbackModalOpen(false)}
          />

          {/* Mesmo mês alterado aqui e em outro aparelho */}
          {driveLinked && sync.conflict && (
            <SyncConflictModal
              key={`${sync.conflict.monthKey}-${sync.conflict.remote.fileId}`}
              conflict={sync.conflict}
              local={{
                activities: conflictActivities.length,
                duration: formatDuration(sumActivityMinutes(conflictActivities)),
              }}
              busy={sync.resolving}
              onResolve={(keep) => void sync.resolveConflict(keep)}
            />
          )}

          {/* Toast Notificação Minimalista */}
          {toastMessage && (
            <div
              role="status"
              className="fixed bottom-4 right-4 left-4 sm:left-auto px-3.5 py-2 rounded-lg border border-brand-text/25 bg-surface shadow-[var(--page-shadow)] text-sm font-medium text-body z-50 flex items-center gap-2 animate-fade-in"
            >
              <CheckCircle2 className="size-3.5 text-brand-text shrink-0" />
              <span>{toastMessage}</span>
            </div>
          )}
        </main>

        <SiteFooter
          onHelp={() => setIsHelpOpen(true)}
          onFeedback={() => setIsFeedbackModalOpen(true)}
        />
        <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      </div>

      {/* ============================================================
           CONTAINER EXCLUSIVO DE IMPRESSÃO (@media print)
           ============================================================ */}
      <div
        ref={printSheetRef}
        className="print-only-wrapper"
        data-profile-id={activeUser.id}
        data-month={monthKey}
        data-blank={showBlankTemplate}
      >
        <OfficialSheet
          user={activeUser}
          monthLabel={monthLabel}
          activities={activities}
          totalMinutes={totalMinutes}
          isBlankTemplate={showBlankTemplate}
        />
      </div>
      <div ref={printAttachmentsRef} className="print-attachments" aria-hidden="true" />
    </>
  );
}
