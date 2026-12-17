"use client";

import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown, Download, LogOut, Pencil, Upload, Users } from "lucide-react";
import { UserProfile } from "@/types";

/** Item da seção Google Drive do menu. */
export interface ParticipantMenuItem {
  label: string;
  icon: ReactNode;
  action: () => void;
}

/**
 * Seção Google Drive do menu. Sem `account`, a pessoa não entrou: o menu mostra
 * `hint` (o benefício) e os itens (Entrar com Google). Com `account`, mostra a
 * inicial, o e-mail, o estado da cópia e os itens (pasta, Sair do Google).
 */
export interface ParticipantMenuGoogle {
  account?: {
    email?: string;
    name?: string;
    /** Estado da cópia, calculado na hora em que o menu abre. */
    status?: (now: number) => string;
  };
  hint?: string;
  items: ParticipantMenuItem[];
}

export interface ParticipantMenuProps {
  user: UserProfile;
  gatName: string;
  onEditProfile: () => void;
  onSwitchParticipant: () => void;
  onSaveCopy: () => void;
  onRestoreCopy: () => void;
  onSignOut: () => void;
  /** Ausente quando o login com Google não está configurado no servidor. */
  google?: ParticipantMenuGoogle;
}

/**
 * Cartão do perfil no topo como botão de menu (padrão "menu button" da
 * WAI-ARIA): aria-haspopup/aria-expanded no botão; setas, Home e End movem o
 * foco entre os itens; Esc fecha e devolve o foco ao botão; Tab ou clique fora
 * fecham. Cada item só chama a ação; as proteções (rascunho, cópia) ficam na
 * página, as mesmas do Concluir.
 */
export function ParticipantMenu({
  user,
  gatName,
  onEditProfile,
  onSwitchParticipant,
  onSaveCopy,
  onRestoreCopy,
  onSignOut,
  google,
}: ParticipantMenuProps) {
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const sectionId = useId();

  const items = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    const move = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") setOpen(false);
  }

  function choose(action: () => void) {
    // Devolve o foco ao botão antes da ação: um diálogo aberto pela ação
    // guarda esse foco e o restaura ao fechar.
    close();
    action();
  }

  const item = (label: string, icon: ReactNode, action: () => void) => (
    <button type="button" role="menuitem" tabIndex={-1} onClick={() => choose(action)}>
      {icon}
      <span>{label}</span>
    </button>
  );

  // Seção com rótulo curto e divisor acima (role="group" dentro do menu).
  const section = (key: string, label: string, children: ReactNode, first = false) => (
    <>
      {!first && <div role="separator" className="participant-menu-separator" />}
      <div role="group" aria-labelledby={`${sectionId}-${key}`} className="participant-menu-section">
        <p role="presentation" id={`${sectionId}-${key}`} className="participant-menu-label">
          {label}
        </p>
        {children}
      </div>
    </>
  );

  return (
    <div className="participant-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="profile-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpenedAt(Date.now());
          setOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpenedAt(Date.now());
            setOpen(true);
          }
        }}
        title={`${user.name} · ${user.role} · GAT ${user.gatNumber} ${gatName}`}
      >
        <span aria-hidden="true">{user.gatNumber}</span>
        <span>
          <strong>{user.name}</strong>
          <small>
            {user.role} · GAT {user.gatNumber}
            <span className="profile-gat-name"> · {gatName}</span>
          </small>
        </span>
        <span className="sr-only">: menu do participante</span>
        <ChevronDown size={18} aria-hidden="true" className="profile-chevron" />
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Menu do participante"
          className="participant-menu-list"
          onKeyDown={onMenuKey}
        >
          <p role="none" className="participant-menu-info">
            GAT {user.gatNumber} · {gatName}
          </p>
          {section("identidade", "Identidade", <>
            {item("Editar identificação", <Pencil size={18} aria-hidden="true" />, onEditProfile)}
            {item("Trocar participante", <Users size={18} aria-hidden="true" />, onSwitchParticipant)}
          </>, true)}
          {section("dados", "Meus dados", <>
            {item("Salvar cópia", <Download size={18} aria-hidden="true" />, onSaveCopy)}
            {item("Restaurar cópia", <Upload size={18} aria-hidden="true" />, onRestoreCopy)}
          </>)}
          {google &&
            section("google", "Google Drive", <>
              {google.account ? (
                <div role="none" className="participant-menu-account" title={google.account.email}>
                  <span aria-hidden="true" className="participant-menu-avatar">
                    {(google.account.name || google.account.email || "G").trim().charAt(0).toUpperCase()}
                  </span>
                  <span>
                    <strong>{google.account.email || google.account.name || "Conta Google"}</strong>
                    {google.account.status && <small>{google.account.status(openedAt)}</small>}
                  </span>
                </div>
              ) : (
                google.hint && (
                  <p role="none" className="participant-menu-hint">
                    {google.hint}
                  </p>
                )
              )}
              {google.items.map((extra) => (
                <Fragment key={extra.label}>{item(extra.label, extra.icon, extra.action)}</Fragment>
              ))}
            </>)}
          <div role="separator" className="participant-menu-separator" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="participant-menu-exit"
            onClick={() => choose(onSignOut)}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Sair</span>
          </button>
          <p role="none" className="participant-menu-hint participant-menu-exit-hint">
            Fecha o participante; os dados ficam neste navegador.
          </p>
        </div>
      )}
    </div>
  );
}
