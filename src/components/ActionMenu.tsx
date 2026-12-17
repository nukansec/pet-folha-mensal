"use client";

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ChevronDown } from "lucide-react";

/** Item do menu: ação (botão) ou link (download, nova aba). */
export interface ActionMenuItem {
  label: string;
  icon: ReactNode;
  title?: string;
  onSelect?: () => void;
  href?: string;
  /** Abre em nova aba, com rel="noopener noreferrer". */
  external?: boolean;
  download?: boolean;
  disabled?: boolean;
}

interface ActionMenuProps {
  label: string;
  icon?: ReactNode;
  items: ActionMenuItem[];
  /** Texto do botão enquanto uma ação do menu está em andamento. */
  busyLabel?: string;
  busy?: boolean;
  className?: string;
}

/**
 * Botão de menu (padrão "menu button" da WAI-ARIA), o mesmo do menu do
 * participante: aria-haspopup/aria-expanded; setas, Home e End movem o foco;
 * Esc fecha e devolve o foco ao botão; Tab ou clique fora fecham. Itens podem
 * ser botões ou links (downloads e páginas externas).
 */
export function ActionMenu({ label, icon, items, busyLabel, busy = false, className = "" }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const entries = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);

  useEffect(() => {
    if (!open) return;
    entries()[0]?.focus();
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
    const list = entries();
    const index = list.indexOf(document.activeElement as HTMLElement);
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

  const entry = (item: ActionMenuItem) => {
    const content = (
      <>
        {item.icon}
        <span>{item.label}</span>
      </>
    );
    if (item.href && !item.disabled)
      return (
        <a
          role="menuitem"
          tabIndex={-1}
          href={item.href}
          title={item.title}
          download={item.download || undefined}
          target={item.external ? "_blank" : undefined}
          rel={item.external ? "noopener noreferrer" : undefined}
          onClick={() => close()}
        >
          {content}
        </a>
      );
    return (
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        title={item.title}
        aria-disabled={item.disabled || undefined}
        onClick={() => {
          if (item.disabled) return;
          // Devolve o foco ao botão antes da ação: um diálogo aberto por ela
          // guarda esse foco e o restaura ao fechar.
          close();
          item.onSelect?.();
        }}
      >
        {content}
      </button>
    );
  };

  return (
    <div className={`action-menu ${className}`.trim()} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="secondary-button action-menu-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-busy={busy || undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {icon}
        <span>{busy && busyLabel ? busyLabel : label}</span>
        <ChevronDown size={16} aria-hidden="true" className="action-menu-chevron" />
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="action-menu-list"
          onKeyDown={onMenuKey}
        >
          {items.map((item) => (
            <Fragment key={item.label}>{entry(item)}</Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
