"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Suspense, use, useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from "react";
import { api, apiDownload, apiWithHeaders, getToken, logoutSession } from "@/lib/api";
import { applyTheme, themeToPref, type ThemeChoice } from "@/lib/theme";
import { useAnnouncer } from "@/lib/announcer";
import { BoardCanvas } from "@/components/BoardCanvas";
import { EditColumnModal } from "@/components/EditColumnModal";
import { AnalyticsView } from "@/components/AnalyticsView";
import { CalendarView } from "@/components/CalendarView";
import { CommandPalette } from "@/components/CommandPalette";
import { FilterBar } from "@/components/FilterBar";
import { FocusTimerBar } from "@/components/FocusTimerBar";
import { ListView } from "@/components/ListView";
import { TaskDetailModal } from "@/components/TaskDetailModal";
import { ActivityDrawer } from "@/components/ActivityDrawer";
import { ArchivedBoardsDrawer } from "@/components/ArchivedBoardsDrawer";
import { TrashDrawer } from "@/components/TrashDrawer";
import { BoardSkeleton } from "@/components/BoardSkeleton";
import { IconSearch } from "@/components/icons";
import { Sidebar } from "@/components/Sidebar";
import { Avatar } from "@/components/Avatar";
import { TeamPanel } from "@/components/TeamPanel";
import { TeamChat } from "@/components/TeamChat";
import { NotificationsPanel } from "@/components/NotificationsPanel";
import { ProfileModal } from "@/components/ProfileModal";
import { FoldersModal } from "@/components/FoldersModal";
import { useFolders } from "@/features/folders/useFolders";
import { IconBell, IconChat } from "@/components/icons";
import { TeamProvider } from "@/features/team/TeamContext";
import { useNotifications, usePresence, useTeam } from "@/features/team/useTeam";
import { atLeast, type AppNotification, type Member } from "@/features/team/model";
import { ApiError } from "@/lib/api";
import { resetClientState } from "@/lib/session";
import { AssistantChat } from "@/components/AssistantChat";
import { ChangePasswordModal, ShortcutsModal } from "@/components/AccountModals";
import type { AssistantAction } from "@/features/assistant/engine";
import { buildCommands, buildDynamicCommands, buildTaskCommands, type BoardCommandCtx } from "@/features/commands/boardCommands";
import { useCreateTask } from "@/features/board/useCreateTask";
import {
  CATEGORY_LABEL,
  filterTasks,
  type BoardSummary,
  type Me,
  type Column,
  type Snapshot,
} from "@/features/board/model";
import { useBoardUrlState } from "@/features/board/useBoardUrlState";
import { useMoveTask } from "@/features/board/useMoveTask";

function BoardPageInner({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = use(params);
  const router = useRouter();
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();

  const { data, isPending, error } = useQuery({
    queryKey: ["board", boardId],
    queryFn: () => api<Snapshot>(`/boards/${boardId}`),
    retry: (n, e) => !(e instanceof ApiError && (e.status === 404 || e.status === 403)) && n < 1,
  });

  const { data: boardsList = [] } = useQuery({
    queryKey: ["boards"],
    queryFn: () => api<BoardSummary[]>("/boards"),
  });

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/users/me"), staleTime: 5 * 60_000 });
  // Favoritos primeiro, depois ordem alfabética
  const sortedBoards = [...boardsList].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));

  const updateBoard = useMutation({
    mutationFn: (patch: { favorite?: boolean; archived?: boolean }) =>
        api<BoardSummary>(`/boards/${boardId}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onMutate: async (patch) => {
      if (patch.favorite === undefined) return {}; // favoritar é otimista; arquivar espera o servidor
      await Promise.all([qc.cancelQueries({ queryKey: ["board", boardId] }), qc.cancelQueries({ queryKey: ["boards"] })]);
      const prevSnap = qc.getQueryData<Snapshot>(["board", boardId]);
      const prevList = qc.getQueryData<BoardSummary[]>(["boards"]);
      if (prevSnap) qc.setQueryData<Snapshot>(["board", boardId], { ...prevSnap, board: { ...prevSnap.board, favorite: patch.favorite } });
      if (prevList) qc.setQueryData<BoardSummary[]>(["boards"], prevList.map((b) => (b.id === boardId ? { ...b, favorite: patch.favorite! } : b)));
      announce(patch.favorite ? "Quadro adicionado aos favoritos." : "Quadro removido dos favoritos.");
      return { prevSnap, prevList };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prevSnap) qc.setQueryData(["board", boardId], ctx.prevSnap);
      if (ctx?.prevList) qc.setQueryData(["boards"], ctx.prevList);
      alert("Não foi possível atualizar o quadro.");
    },
    onSuccess: (_r, patch) => {
      if (!patch.archived) return;
      announce("Quadro arquivado.");
      const next = boardsList.find((b) => b.id !== boardId);
      router.push(next ? `/boards/${next.id}` : "/login");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["boards"] });
      qc.invalidateQueries({ queryKey: ["boards-archived"] });
      qc.invalidateQueries({ queryKey: ["board", boardId] });
    },
  });

  const move = useMoveTask(boardId);
  const createTask = useCreateTask(boardId);
  const moveBoardFolder = useMutation({
    mutationFn: (folderId: string | null) =>
      api(`/boards/${boardId}`, { method: "PATCH", body: JSON.stringify(folderId ? { folderId } : { clearFolder: true }) }),
    onSuccess: (_r, folderId) => {
      qc.invalidateQueries({ queryKey: ["boards"] });
      qc.invalidateQueries({ queryKey: ["folders"] });
      announce(folderId ? "Quadro movido de pasta." : "Quadro tirado da pasta.");
    },
  });

  // Visão e filtros vivem na URL (?view=list&q=...&prio=HIGH)
  const { view, setView, filters, setFilters } = useBoardUrlState();
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string>("");
  const [trashOpen, setTrashOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  // Equipe e barra lateral
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamChatOpen, setTeamChatOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { try { setCollapsed(localStorage.getItem("pb_sidebar_collapsed") === "1"); } catch { /* ok */ } }, []);
  const toggleCollapsed = () => setCollapsed((c) => { try { localStorage.setItem("pb_sidebar_collapsed", c ? "0" : "1"); } catch { /* ok */ } return !c; });
  const loaded = !!data;
  const { data: folders = [] } = useFolders(loaded);
  const [foldersOpen, setFoldersOpen] = useState<null | "manage" | "create">(null);
  const { data: team } = useTeam(boardId, loaded);
  const { data: presence } = usePresence(boardId, loaded);
  useNotifications(loaded);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatQuestion, setChatQuestion] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Criação / edição de colunas
  const [newColOpen, setNewColOpen] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColCat, setNewColCat] = useState<"TODO" | "DOING" | "DONE">("DOING");
  const [newColWip, setNewColWip] = useState("");
  const [editingCol, setEditingCol] = useState<Column | null>(null);

  // Criação de novo quadro & Importação JSON
  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardTemplate, setNewBoardTemplate] = useState("DEFAULT");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Atalho global Ctrl+K / Cmd+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const createColumn = useMutation({
    mutationFn: () =>
      api(`/boards/${boardId}/columns`, {
        method: "POST",
        body: JSON.stringify({
          name: newColName.trim(),
          category: newColCat,
          wipLimit: newColWip ? Number(newColWip) : null,
        }),
      }),
    onSuccess: () => {
      setNewColName("");
      setNewColWip("");
      setNewColOpen(false);
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Nova coluna criada.");
    },
    onError: (err) => alert(err instanceof Error ? err.message : "Erro ao criar coluna."),
  });

  const updateColumn = useMutation({
    mutationFn: (col: { id: string; name: string; category: string; wipLimit: number | null }) =>
      api(`/columns/${col.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: col.name,
          category: col.category,
          wipLimit: col.wipLimit,
          clearWipLimit: col.wipLimit === null,
        }),
      }),
    onSuccess: () => {
      setEditingCol(null);
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Coluna atualizada.");
    },
  });

  const moveColumn = useMutation({
    mutationFn: (v: { colId: string; afterId: string | null; beforeId: string | null }) =>
      api(`/columns/${v.colId}/move`, {
        method: "POST",
        body: JSON.stringify({ afterId: v.afterId, beforeId: v.beforeId }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Ordem das colunas atualizada.");
    },
  });

  const deleteColumn = useMutation({
    mutationFn: (colId: string) => api(`/columns/${colId}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      qc.invalidateQueries({ queryKey: ["trash-columns", boardId] });
      announce("Coluna movida para a lixeira.");
    },
    onError: (err) => alert(err instanceof Error ? err.message : "Não foi possível excluir a coluna."),
  });

  const createBoard = useMutation({
    mutationFn: () =>
      api<BoardSummary>("/boards", {
        method: "POST",
        body: JSON.stringify({ name: newBoardName.trim(), template: newBoardTemplate }),
      }),
    onSuccess: (created) => {
      setNewBoardName("");
      setNewBoardOpen(false);
      qc.invalidateQueries({ queryKey: ["boards"] });
      router.push(`/boards/${created.id}`);
    },
  });

  const importJson = useMutation({
    mutationFn: (payload: unknown) =>
      apiWithHeaders<Snapshot>(`/boards/${boardId}/import/json`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: ({ headers }) => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce(headers.get("X-Backup-Integrity") === "verified"
        ? "Backup importado. Assinatura HMAC conferida: o arquivo não foi alterado."
        : "Backup importado. Arquivo sem assinatura (formato anterior à v4).");
    },
    onError: (err) => alert(err instanceof Error ? err.message : "Falha ao importar JSON."),
  });

  const quickFocus = useMutation({
    mutationFn: (taskId: string) =>
      api("/focus/start", {
        method: "POST",
        body: JSON.stringify({ taskId, kind: "POMODORO", plannedSeconds: 1500 }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Pomodoro de 25 min iniciado.");
    },
    onError: (err) => alert(err instanceof Error ? err.message : "Não foi possível iniciar o foco."),
  });

  const stopFocus = useMutation({
    mutationFn: () => api("/focus/stop", { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Sessão de foco encerrada e tempo registrado.");
    },
    onError: () => alert("Não foi possível encerrar a sessão de foco."),
  });

  if (isPending) return <BoardSkeleton />;
  if (error || !data) {
    const missing = error instanceof ApiError && (error.status === 404 || error.status === 403);
    const other = boardsList.find((b) => b.id !== boardId);
    return (
      <div className="board-missing" role="alert">
        <h1>{missing ? "Quadro não encontrado" : "Não foi possível carregar o quadro"}</h1>
        <p>{missing ? "Ele não existe ou você não faz parte da equipe dele. Peça a um administrador do quadro para adicionar você." : "Verifique sua conexão e tente de novo."}</p>
        <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
          {other && <button type="button" className="primary" onClick={() => router.push(`/boards/${other.id}`)}>Ir para “{other.name}”</button>}
          <button type="button" onClick={async () => { await logoutSession(); resetClientState(qc); router.push("/login"); }}>Sair</button>
        </div>
      </div>
    );
  }

  const visibleTasks = filterTasks(data, filters);
  const editingTask = editingTaskId ? data.tasks.find((t) => t.id === editingTaskId) ?? null : null;

  async function handleExportJson() {
    try {
      await apiDownload(`/boards/${boardId}/export/json`, `pulseboard-${data!.board.key.toLowerCase()}.json`);
      announce("Backup JSON exportado.");
    } catch {
      alert("Erro ao exportar JSON.");
    }
  }

  async function handleExportCsv() {
    try {
      await apiDownload(`/boards/${boardId}/export/csv`, `pulseboard-${data!.board.key.toLowerCase()}.csv`);
      announce("Planilha CSV exportada.");
    } catch {
      alert("Erro ao exportar CSV.");
    }
  }

  function setThemeEverywhere(t: ThemeChoice) {
    applyTheme(t);
    if (getToken()) api("/users/me", { method: "PATCH", body: JSON.stringify({ themePref: themeToPref(t) }) }).catch(() => {});
    announce(`Tema ${t === "light" ? "claro" : t === "dark" ? "escuro" : "automático"} aplicado.`);
  }

  function archiveBoard() {
    if (window.confirm(`Arquivar o quadro "${data!.board.name}"? Você poderá desarquivá-lo depois.`)) updateBoard.mutate({ archived: true });
  }

  function openChat(question?: string) {
    if (question) setChatQuestion(question);
    setChatOpen(true);
  }

  const startFocusOn = (taskId: string) => {
    setFocusTaskId(taskId);
    quickFocus.mutate(taskId);
  };

  const cmdCtx: BoardCommandCtx = {
    snap: data,
    boards: sortedBoards,
    filters,
    setView,
    setFilters,
    openTask: setEditingTaskId,
    openNewColumn: () => setNewColOpen(true),
    openNewBoard: () => setNewBoardOpen(true),
    openTrash: () => setTrashOpen(true),
    openActivity: () => setActivityOpen(true),
    openArchived: () => setArchivedOpen(true),
    exportJson: handleExportJson,
    exportCsv: handleExportCsv,
    importJson: () => fileInputRef.current?.click(),
    toggleFavorite: () => updateBoard.mutate({ favorite: !data.board.favorite }),
    archiveBoard,
    switchBoard: (id) => router.push(`/boards/${id}`),
    setTheme: setThemeEverywhere,
    openChat,
    openShortcuts: () => setShortcutsOpen(true),
    openChangePassword: () => setPwOpen(true),
    logout: async () => { await logoutSession(); resetClientState(qc); router.push("/login"); },
    openTeam: () => setTeamOpen(true),
    openTeamChat: () => setTeamChatOpen(true),
    openNotifications: () => setNotifsOpen(true),
    openProfile: () => setProfileOpen(true),
    folders,
    openFolders: () => setFoldersOpen("manage"),
    newFolder: () => setFoldersOpen("create"),
    moveBoardToFolder: (folderId) => moveBoardFolder.mutate(folderId),
    meId: me?.id,
    canEdit: atLeast(data.myRole ?? "OWNER", "MEMBER"),
    isAdmin: atLeast(data.myRole ?? "OWNER", "ADMIN"),
    toggleSidebar: toggleCollapsed,
    startFocus: startFocusOn,
    stopFocus: () => stopFocus.mutate(),
    focusSearch: () => { if (view === "analytics") setView("board"); requestAnimationFrame(() => document.getElementById("filter-search")?.focus()); },
    createTask: (title, columnId) => createTask.mutate({ id: crypto.randomUUID(), columnId, title }),
  };

  function handleAssistantAction(a: AssistantAction) {
    switch (a.type) {
      case "openTask": setEditingTaskId(a.taskId); break;
      case "setView": setView(a.view); break;
      case "setFilters": setFilters({ ...filters, ...a.filters }); if (view === "analytics") setView("board"); break;
      case "createTask": createTask.mutate({ id: crypto.randomUUID(), columnId: a.columnId, title: a.title }); break;
      case "startFocus": startFocusOn(a.taskId); break;
      case "command": {
        const map: Record<typeof a.command, () => void> = {
          palette: () => setCmdOpen(true),
          shortcuts: () => setShortcutsOpen(true),
          newColumn: () => setNewColOpen(true),
          exportJson: handleExportJson,
          importJson: () => fileInputRef.current?.click(),
          trash: () => setTrashOpen(true),
          changePassword: () => setPwOpen(true),
          activity: () => setActivityOpen(true),
          team: () => setTeamOpen(true),
          teamChat: () => setTeamChatOpen(true),
        };
        map[a.command]();
        break;
      }
    }
  }

  function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importJson.mutate(parsed);
      } catch {
        alert("O arquivo selecionado não é um JSON válido.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  const isAdmin = atLeast(data.myRole ?? "OWNER", "ADMIN");
  const canEdit = atLeast(data.myRole ?? "OWNER", "MEMBER");
  const onlineIds = new Set(presence?.online ?? []);
  const members: Member[] = (team?.members ?? []).map((m) => ({ ...m, online: onlineIds.has(m.userId) || (m.userId === me?.id) }));
  const myMember = members.find((m) => m.userId === me?.id);
  const onlineMembers = members.filter((m) => m.online);
  const unreadChat = presence?.unreadChat ?? 0;
  const unreadNotifications = presence?.unreadNotifications ?? 0;

  function openNotification(n: AppNotification) {
    setNotifsOpen(false);
    if (n.boardId && n.boardId !== boardId) { router.push(`/boards/${n.boardId}`); return; }
    if (n.type === "MENTION") setTeamChatOpen(true);
    else if (n.taskId && data!.tasks.some((t) => t.id === n.taskId)) setEditingTaskId(n.taskId);
    else if (n.type === "MEMBER_ADDED" || n.type === "ROLE_CHANGED" || n.type === "INVITE_ACCEPTED") setTeamOpen(true);
  }

  return (
    <TeamProvider value={{ meId: me?.id, myRole: data.myRole, members, online: onlineIds }}>
    <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
      <Sidebar
        me={me}
        myMember={myMember}
        myRole={data.myRole}
        currentBoardId={boardId}
        boards={boardsList}
        folders={folders}
        onNewFolder={() => setFoldersOpen("create")}
        onManageFolders={() => setFoldersOpen("manage")}
        online={onlineMembers}
        memberCount={members.length}
        unreadChat={unreadChat}
        unreadNotifications={unreadNotifications}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        onProfile={() => setProfileOpen(true)}
        onTeam={() => setTeamOpen(true)}
        onChat={() => setTeamChatOpen(true)}
        onNotifications={() => setNotifsOpen(true)}
        onActivity={() => setActivityOpen(true)}
        onTrash={() => setTrashOpen(true)}
        onAssistant={() => openChat()}
        onSwitchBoard={(id) => router.push(`/boards/${id}`)}
        onNewBoard={() => setNewBoardOpen(true)}
        onArchived={() => setArchivedOpen(true)}
        onArchiveBoard={archiveBoard}
        onExportJson={handleExportJson}
        onExportCsv={handleExportCsv}
        onImport={() => fileInputRef.current?.click()}
        onChangePassword={() => setPwOpen(true)}
        onShortcuts={() => setShortcutsOpen(true)}
        onLogout={async () => { await logoutSession(); resetClientState(qc); router.push("/login"); }}
      />

      <div className="app-main">
      {/* Cabeçalho fixo: barra do quadro + filtros, com fundo desfocado quando o conteúdo passa por baixo */}
      <div className="board-header">
      <div className="pulse-topbar">
        <div className="pulse-topbar__left">
          <h1 className="pulse-topbar__title">{data.board.name}</h1>
          <button
              type="button"
              className="pulse-icon-btn"
              aria-pressed={data.board.favorite}
              aria-label={data.board.favorite ? "Remover quadro dos favoritos" : "Favoritar quadro"}
              onClick={() => updateBoard.mutate({ favorite: !data.board.favorite })}
          >
            {data.board.favorite ? "★" : "☆"}
          </button>
          {data.myRole && data.myRole !== "OWNER" && (
            <span className={`role-badge role-badge--${data.myRole.toLowerCase()}`}>{data.myRole === "ADMIN" ? "Administrador" : data.myRole === "MEMBER" ? "Membro" : "Observador"}</span>
          )}
        </div>

        <nav aria-label="Modos de visualização" className="pulse-tabs">
          {([["board", "Quadro"], ["list", "Lista"], ["calendar", "Calendário"], ["analytics", "Analytics"]] as const).map(([v, label]) => (
              <button key={v} type="button" className="pulse-tab" aria-current={view === v ? "page" : undefined} onClick={() => setView(v)}>
                {label}
              </button>
          ))}
        </nav>

        <div className="pulse-topbar__right">
          <button type="button" className="presence-stack" onClick={() => setTeamOpen(true)}>
            <span className="sr-only">Equipe: {onlineMembers.length} de {members.length} online. Abrir equipe e acessos</span>
            {members.slice(0, 4).map((m) => <Avatar key={m.userId} id={m.userId} name={m.displayName} src={m.avatar} size={32} online={m.online} />)}
            {members.length > 4 && <span className="presence-stack__more" aria-hidden="true">+{members.length - 4}</span>}
          </button>
          <div className="pulse-popover-wrap">
            <button type="button" className="pulse-icon-btn pulse-bell" aria-expanded={notifsOpen} onClick={() => setNotifsOpen((o) => !o)}
              aria-label={`Notificações${unreadNotifications ? `, ${unreadNotifications} não lidas` : ""}`}>
              <IconBell width={18} height={18} />
              {unreadNotifications > 0 && <span className="pulse-dot-badge" aria-hidden="true">{unreadNotifications > 9 ? "9+" : unreadNotifications}</span>}
            </button>
            {notifsOpen && <NotificationsPanel onClose={() => setNotifsOpen(false)} onOpen={openNotification} />}
          </div>
          <button type="button" className="pulse-icon-btn" onClick={() => setTeamChatOpen(true)}
            aria-label={`Chat da equipe${unreadChat ? `, ${unreadChat} mensagens não lidas` : ""}`}>
            <IconChat width={18} height={18} />
            {unreadChat > 0 && <span className="pulse-dot-badge" aria-hidden="true">{unreadChat > 9 ? "9+" : unreadChat}</span>}
          </button>
          <button type="button" className="pulse-cmd-btn" aria-keyshortcuts="Control+K" onClick={() => setCmdOpen(true)}>
            <IconSearch width={14} height={14} />
            <span className="pulse-cmd-btn__text">Buscar ou executar…</span>
            <kbd>Ctrl</kbd><kbd>K</kbd>
          </button>
        </div>
      </div>
      <input ref={fileInputRef} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Escolher arquivo de backup JSON para importar" onChange={handleImportFile} />

      {/* Filtros Combinados */}
      {view !== "analytics" && (
        <FilterBar
          filters={filters}
          onChange={setFilters}
          labels={data.labels}
          totalCount={data.tasks.length}
          filteredCount={visibleTasks.length}
          people={members}
          meId={me?.id}
        />
      )}
      </div>{/* board-header */}

      {/* Visualização Ativa */}
      {view === "board" && (
        <BoardCanvas
          snap={data}
          visibleTasks={visibleTasks}
          onMoveTask={(v) => move.mutate(v)}
          onMoveColumn={(v) => moveColumn.mutate(v)}
          onEditCol={setEditingCol}
          onNewCol={() => setNewColOpen(true)}
          onOpenTask={(id) => setEditingTaskId(id)}
          onFocusTask={startFocusOn}
          canEdit={canEdit}
          isAdmin={isAdmin}
        />
      )}

      {view === "list" && (
        <ListView
          snap={data}
          tasks={visibleTasks}
          onOpenTask={(t) => setEditingTaskId(t.id)}
          onMoveColumn={(taskId, toColumnId) => move.mutate({ taskId, toColumnId, afterId: null, beforeId: null })}
          onFocusTask={startFocusOn}
        />
      )}

      {view === "calendar" && (
        <CalendarView
          snap={data}
          tasks={visibleTasks}
          onOpenTask={(t) => setEditingTaskId(t.id)}
        />
      )}

      {view === "analytics" && <AnalyticsView boardId={boardId} />}
      </div>{/* app-main */}

      {/* Equipe: acessos, chat e perfil */}
      {teamOpen && (
        <TeamPanel boardId={boardId} boardName={data.board.name} meId={me?.id} team={team ? { ...team, members } : undefined}
          onClose={() => setTeamOpen(false)}
          onLeft={() => { setTeamOpen(false); qc.invalidateQueries({ queryKey: ["boards"] }); const next = boardsList.find((b) => b.id !== boardId); router.push(next ? `/boards/${next.id}` : "/login"); }} />
      )}
      {teamChatOpen && (
        <TeamChat boardId={boardId} boardName={data.board.name} meId={me?.id} members={members} isAdmin={isAdmin} onClose={() => setTeamChatOpen(false)} />
      )}
      {profileOpen && me && <ProfileModal me={me} boardId={boardId} myMember={myMember} onClose={() => setProfileOpen(false)} />}
      {foldersOpen && (
        <FoldersModal folders={folders} boards={boardsList} startCreating={foldersOpen === "create"} onClose={() => setFoldersOpen(null)} />
      )}

      {/* Modal de Edição / Detalhes do Cartão */}
      {editingTask && (
        <TaskDetailModal
          snap={data}
          task={editingTask}
          onClose={() => setEditingTaskId(null)}
          onStartFocus={startFocusOn}
        />
      )}

      {/* Drawer de Lixeira (Cartões + Colunas) */}
      {trashOpen && <TrashDrawer snap={data} onClose={() => setTrashOpen(false)} />}
      {activityOpen && <ActivityDrawer snap={data} onClose={() => setActivityOpen(false)} />}
      {archivedOpen && <ArchivedBoardsDrawer onClose={() => setArchivedOpen(false)} />}

      {/* Paleta de Comandos (Ctrl + K) */}
      <CommandPalette
        userId={me?.id}
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        commands={buildCommands(cmdCtx)}
        taskCommands={buildTaskCommands(cmdCtx)}
        dynamicCommands={(q) => buildDynamicCommands(cmdCtx, q)}
      />

      {/* Pilha fixa do canto inferior direito: assistente em cima, timer de foco embaixo */}
      <div className="pulse-dock">
        <AssistantChat
          snap={data}
          open={chatOpen}
          onOpenChange={setChatOpen}
          pendingQuestion={chatQuestion}
          onPendingConsumed={() => setChatQuestion(null)}
          onAction={handleAssistantAction}
        />
        {canEdit && (
          <FocusTimerBar
            snap={data}
            selectedTaskId={focusTaskId}
            onSelectTask={setFocusTaskId}
          />
        )}
      </div>
      {pwOpen && <ChangePasswordModal email={me?.email} onClose={() => setPwOpen(false)} />}
      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {/* Modal: Nova Coluna */}
      {newColOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-col-title" onClick={() => setNewColOpen(false)}>
          <form
            className="modal-panel"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e: SyntheticEvent) => {
              e.preventDefault();
              if (newColName.trim()) createColumn.mutate();
            }}
          >
            <h2 id="new-col-title" style={{ marginTop: 0 }}>Nova Coluna</h2>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <label className="field">
                <span>Nome da coluna</span>
                <input value={newColName} onChange={(e) => setNewColName(e.target.value)} required maxLength={60} autoFocus />
              </label>
              <label className="field">
                <span>Categoria de fluxo (para Cycle Time)</span>
                <select value={newColCat} onChange={(e) => setNewColCat(e.target.value as "TODO" | "DOING" | "DONE")}>
                  {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Limite WIP (opcional)</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  placeholder="Sem limite"
                  value={newColWip}
                  onChange={(e) => setNewColWip(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setNewColOpen(false)}>Cancelar</button>
                <button type="submit" className="primary">Criar coluna</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Configurar Coluna */}
      {editingCol && (
        <EditColumnModal
          col={editingCol}
          onClose={() => setEditingCol(null)}
          onSave={(updated) => updateColumn.mutate(updated)}
          onDelete={() => {
            deleteColumn.mutate(editingCol.id);
            setEditingCol(null);
          }}
        />
      )}

      {/* Modal: Novo Quadro */}
      {newBoardOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-board-title" onClick={() => setNewBoardOpen(false)}>
          <form
            className="modal-panel"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (newBoardName.trim()) createBoard.mutate();
            }}
          >
            <h2 id="new-board-title" style={{ marginTop: 0 }}>Criar Novo Quadro</h2>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <label className="field">
                <span>Nome do quadro</span>
                <input value={newBoardName} onChange={(e) => setNewBoardName(e.target.value)} required maxLength={80} autoFocus />
              </label>
              <label className="field">
                <span>Template inicial</span>
                <select value={newBoardTemplate} onChange={(e) => setNewBoardTemplate(e.target.value)}>
                  <option value="DEFAULT">Fluxo Básico (A fazer, Em andamento, Concluído)</option>
                  <option value="SPRINT">Sprint de Desenvolvimento (com WIP e Code Review)</option>
                  <option value="STUDY">Plano de Estudos (Temas, Praticando, Revisado)</option>
                </select>
              </label>
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setNewBoardOpen(false)}>Cancelar</button>
                <button type="submit" className="primary">Criar quadro</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
    </TeamProvider>
  );
}

// useSearchParams exige Suspense para o build do Next.
export default function BoardPage(props: { params: Promise<{ boardId: string }> }) {
  return (
      <Suspense fallback={<BoardSkeleton />}>
      <BoardPageInner {...props} />
    </Suspense>
  );
}
