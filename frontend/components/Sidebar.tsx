"use client";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { Brand } from "@/components/Brand";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import {
  IconArchive, IconBell, IconBoard, IconChat, IconChevronLeft, IconChevronRight, IconDownload, IconHistory,
  IconFolder, IconFolderPlus, IconKeyboard, IconLock, IconLogout, IconPlus, IconSparkle, IconStar, IconTrash,
  IconUpload, IconUsers,
} from "@/components/icons";
import type { BoardSummary, Me, Role } from "@/features/board/model";
import { atLeast, ROLE_LABEL, type Member } from "@/features/team/model";
import { groupBoards, type Folder } from "@/features/folders/model";

type Item = { key: string; label: string; icon: ReactNode; onClick: () => void; badge?: number; current?: boolean; disabled?: boolean; danger?: boolean; hint?: string };

export type SidebarProps = {
  me?: Me;
  myMember?: Member;
  myRole?: Role;
  currentBoardId: string;
  boards: BoardSummary[];
  folders: Folder[];
  onNewFolder: () => void;
  onManageFolders: () => void;
  online: Member[];
  memberCount: number;
  unreadChat: number;
  unreadNotifications: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onProfile: () => void;
  onTeam: () => void;
  onChat: () => void;
  onNotifications: () => void;
  onActivity: () => void;
  onTrash: () => void;
  onAssistant: () => void;
  onSwitchBoard: (id: string) => void;
  onNewBoard: () => void;
  onArchived: () => void;
  onArchiveBoard: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImport: () => void;
  onChangePassword: () => void;
  onShortcuts: () => void;
  onLogout: () => void;
};

const OPEN_KEY = "pb_open_folders";

/**
 * Barra lateral: perfil com foto, o quadro atual e a equipe, a árvore de pastas com os quadros,
 * dados e conta. Neumórfica (trilho em relevo) com itens de argila; recolhível para uma coluna de ícones.
 */
export function Sidebar(p: SidebarProps) {
  const isAdmin = atLeast(p.myRole, "ADMIN");
  const canEdit = atLeast(p.myRole, "MEMBER");
  const roleText = p.myRole ? ROLE_LABEL[p.myRole] : "";
  const groups = groupBoards(p.folders, p.boards);

  // Pastas abertas: lembradas por usuário. Na primeira visita abre a pasta do quadro atual;
  // depois disso, trocar de quadro só ABRE a pasta dele (nunca fecha o que a pessoa deixou aberto).
  const storeKey = `${OPEN_KEY}:${p.me?.id ?? "anon"}`;
  const [open, setOpen] = useState<Set<string>>(new Set());
  const ready = useRef(false);
  const currentKey = groups.find((g) => g.boards.some((b) => b.id === p.currentBoardId))?.id ?? null;

  useEffect(() => { ready.current = false; }, [storeKey]);
  useEffect(() => {
    if (ready.current || p.boards.length === 0) return;
    ready.current = true;
    let saved: string[] | null = null;
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) saved = JSON.parse(raw) as string[];
    } catch { /* navegação privada */ }
    setOpen(new Set(saved ?? (currentKey === null ? ["none"] : [currentKey])));
  }, [storeKey, currentKey, p.boards.length]);

  useEffect(() => {
    if (!ready.current) return;
    const key = currentKey ?? "none";
    setOpen((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, [currentKey]);

  function toggleFolder(key: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      try { localStorage.setItem(storeKey, JSON.stringify([...next])); } catch { /* ok */ }
      return next;
    });
  }

  const run = (fn: () => void) => () => fn();

  const renderItem = (it: Item) => (
    <button
      type="button"
      className={`pulse-side-item ${it.current ? "is-current" : ""} ${it.danger ? "is-danger" : ""}`}
      aria-current={it.current ? "page" : undefined}
      disabled={it.disabled}
      title={p.collapsed ? it.label : it.disabled ? "Seu papel neste quadro não permite" : undefined}
      onClick={run(it.onClick)}
    >
      <span className="pulse-side-item__icon" aria-hidden="true">{it.icon}</span>
      <span className="pulse-side-item__label">{it.label}</span>
      {it.hint && <span className="pulse-side-item__hint">{it.hint}</span>}
      {!!it.badge && it.key !== "team" && <span className="pulse-side-item__badge">{it.badge > 99 ? "99+" : it.badge}<span className="sr-only"> não lidas</span></span>}
    </button>
  );

  const boardItem = (b: BoardSummary): Item => ({
    key: `b-${b.id}`,
    label: b.name,
    hint: b.role && b.role !== "OWNER" ? ROLE_LABEL[b.role] : undefined,
    icon: b.favorite ? <IconStar width={16} height={16} /> : <IconBoard width={16} height={16} />,
    current: b.id === p.currentBoardId,
    onClick: () => p.onSwitchBoard(b.id),
  });

  const sections: { title: string; items: Item[] }[] = [
    {
      title: "Este quadro",
      items: [
        { key: "team", label: "Equipe e acessos", icon: <IconUsers width={18} height={18} />, onClick: p.onTeam, badge: p.memberCount, hint: isAdmin ? "Gerenciar" : undefined },
        { key: "chat", label: "Chat da equipe", icon: <IconChat width={18} height={18} />, onClick: p.onChat, badge: p.unreadChat },
        { key: "notif", label: "Notificações", icon: <IconBell width={18} height={18} />, onClick: p.onNotifications, badge: p.unreadNotifications },
        { key: "activity", label: "Atividade", icon: <IconHistory width={18} height={18} />, onClick: p.onActivity },
        { key: "trash", label: "Lixeira", icon: <IconTrash width={18} height={18} />, onClick: p.onTrash },
        { key: "assistant", label: "Assistente Pulse", icon: <IconSparkle width={18} height={18} />, onClick: p.onAssistant },
      ],
    },
    {
      title: "Dados",
      items: [
        { key: "json", label: "Exportar JSON", icon: <IconDownload width={18} height={18} />, onClick: p.onExportJson, disabled: !canEdit },
        { key: "csv", label: "Exportar CSV", icon: <IconDownload width={18} height={18} />, onClick: p.onExportCsv },
        { key: "import", label: "Importar JSON", icon: <IconUpload width={18} height={18} />, onClick: p.onImport, disabled: !isAdmin },
        { key: "archived", label: "Quadros arquivados", icon: <IconArchive width={18} height={18} />, onClick: p.onArchived },
        { key: "archive", label: "Arquivar este quadro", icon: <IconArchive width={18} height={18} />, onClick: p.onArchiveBoard, disabled: !isAdmin || p.boards.length <= 1, danger: true },
      ],
    },
    {
      title: "Conta",
      items: [
        { key: "password", label: "Alterar senha", icon: <IconLock width={18} height={18} />, onClick: p.onChangePassword },
        { key: "shortcuts", label: "Atalhos de teclado", icon: <IconKeyboard width={18} height={18} />, onClick: p.onShortcuts },
        { key: "logout", label: "Sair", icon: <IconLogout width={18} height={18} />, onClick: p.onLogout },
      ],
    },
  ];

  return (
    <>
      <aside id="pulse-sidebar" className="pulse-sidebar" aria-label="Barra lateral">
        <div className="pulse-sidebar__top">
          <Brand compact={p.collapsed} />
          <button type="button" className="pulse-sidebar__collapse" onClick={p.onToggleCollapsed}
            aria-label={p.collapsed ? "Expandir barra lateral" : "Recolher barra lateral"} aria-expanded={!p.collapsed} aria-controls="pulse-sidebar">
            {p.collapsed ? <IconChevronRight width={16} height={16} /> : <IconChevronLeft width={16} height={16} />}
          </button>
        </div>

        <button type="button" className="pulse-profile" onClick={run(p.onProfile)}>
          <span className="sr-only">Editar perfil: </span>
          <Avatar id={p.me?.id ?? "me"} name={p.me?.displayName ?? "?"} src={p.me?.avatar} size={p.collapsed ? 44 : 56} online />
          <span className="pulse-profile__text">
            <strong>{p.me?.displayName ?? "…"}</strong>
            <span>{[p.myMember?.title, roleText].filter(Boolean).join(" · ") || p.me?.email}</span>
          </span>
        </button>

        <nav className="pulse-sidebar__nav" aria-label="Navegação">
          {sections.map((sec, secIdx) => (
            <Fragment key={sec.title}>
              <section className="pulse-sidebar__section" aria-label={sec.title}>
                <h2 className="pulse-sidebar__heading">{sec.title}</h2>
                <ul>
                  {sec.items.map((it) => (
                    <li key={it.key}>{renderItem(it)}</li>
                  ))}
                </ul>
              </section>

              {/* A árvore de pastas entra logo depois de "Este quadro" */}
              {secIdx === 0 && (
                <section className="pulse-sidebar__section" aria-label="Pastas e quadros">
                  <h2 className="pulse-sidebar__heading pulse-sidebar__heading--row">
                    <span>Pastas</span>
                    <span className="pulse-sidebar__heading-actions">
                      <button type="button" onClick={run(p.onNewFolder)} title="Nova pasta">
                        <IconFolderPlus width={15} height={15} aria-hidden="true" />
                        <span className="sr-only">Nova pasta</span>
                      </button>
                      <button type="button" onClick={run(p.onManageFolders)} title="Organizar pastas e quadros">
                        <span aria-hidden="true">⋯</span>
                        <span className="sr-only">Organizar pastas e quadros</span>
                      </button>
                    </span>
                  </h2>
                  <ul className="pulse-folders">
                    {groups.map((g) => {
                      const key = g.id ?? "none";
                      const isOpen = open.has(key) || p.collapsed;
                      return (
                        <li key={key} className="pulse-folder">
                          {!p.collapsed && (
                            <button
                              type="button"
                              className="pulse-folder__row"
                              aria-expanded={isOpen}
                              onClick={() => toggleFolder(key)}
                            >
                              <span className={`pulse-folder__caret ${isOpen ? "is-open" : ""}`} aria-hidden="true">
                                <IconChevronRight width={13} height={13} />
                              </span>
                              <span className={`pulse-folder__icon label-${g.colorToken}`} aria-hidden="true">
                                <IconFolder width={15} height={15} />
                              </span>
                              <span className="pulse-folder__name">{g.name}</span>
                              {g.kind === "PERSONAL" && <span className="pulse-folder__tag">pessoal</span>}
                              <span className="pulse-folder__count">{g.boards.length}</span>
                            </button>
                          )}
                          {isOpen && (
                            <ul className={p.collapsed ? "" : "pulse-folder__boards"}>
                              {g.boards.map((b) => <li key={b.id}>{renderItem(boardItem(b))}</li>)}
                              {!p.collapsed && g.boards.length === 0 && (
                                <li className="pulse-folder__empty">Pasta vazia</li>
                              )}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <ul>
                    <li>{renderItem({ key: "new-board", label: "Novo quadro", icon: <IconPlus width={18} height={18} />, onClick: p.onNewBoard })}</li>
                  </ul>
                </section>
              )}
            </Fragment>
          ))}
        </nav>

        <div className="pulse-sidebar__online" aria-label="Online agora">
          <span className="pulse-sidebar__heading">Online agora · {p.online.length}</span>
          <div className="pulse-sidebar__online-list">
            {p.online.slice(0, 6).map((m) => (
              <Avatar key={m.userId} id={m.userId} name={m.displayName} src={m.avatar} size={30} online label={`${m.displayName} está online`} />
            ))}
            {p.online.length === 0 && <span className="muted-text" style={{ fontSize: 12 }}>Só você por aqui.</span>}
          </div>
        </div>
        <div className="pulse-sidebar__theme"><ThemeSwitcher compact={p.collapsed} /></div>
      </aside>
    </>
  );
}
