import { rankNext } from "@/features/assistant/engine";
import { INITIAL_FILTERS, PRIORITY_LABEL, taskCode, type BoardSummary, type FilterState, type Snapshot } from "@/features/board/model";
import type { ViewMode } from "@/features/board/useBoardUrlState";
import type { Folder } from "@/features/folders/model";
import type { ThemeChoice } from "@/lib/theme";
import type { Command } from "./search";

/** Tudo o que a paleta precisa para agir sobre a página do quadro. */
export type BoardCommandCtx = {
  snap: Snapshot;
  boards: BoardSummary[];
  filters: FilterState;
  setView: (v: ViewMode) => void;
  setFilters: (f: FilterState) => void;
  openTask: (taskId: string) => void;
  openNewColumn: () => void;
  openNewBoard: () => void;
  openTrash: () => void;
  openActivity: () => void;
  openArchived: () => void;
  exportJson: () => void;
  exportCsv: () => void;
  importJson: () => void;
  toggleFavorite: () => void;
  archiveBoard: () => void;
  switchBoard: (id: string) => void;
  setTheme: (t: ThemeChoice) => void;
  openChat: (question?: string) => void;
  openShortcuts: () => void;
  openChangePassword: () => void;
  logout: () => void;
  startFocus: (taskId: string) => void;
  stopFocus: () => void;
  focusSearch: () => void;
  createTask: (title: string, columnId: string) => void;
  openTeam: () => void;
  openTeamChat: () => void;
  openNotifications: () => void;
  openProfile: () => void;
  folders: Folder[];
  openFolders: () => void;
  newFolder: () => void;
  moveBoardToFolder: (folderId: string | null) => void;
  toggleSidebar: () => void;
  meId?: string;
  canEdit: boolean;
  isAdmin: boolean;
};

/** Comandos fixos, já na ordem dos grupos exibidos com a busca vazia. */
export function buildCommands(ctx: BoardCommandCtx): Command[] {
  const { snap } = ctx;
  const withFilter = (patch: Partial<FilterState>) => () => {
    ctx.setFilters({ ...ctx.filters, ...patch });
    ctx.setView("board");
  };
  const next = rankNext(snap)[0];
  const firstTodo = snap.columns.find((c) => c.category === "TODO") ?? snap.columns[0];

  const cmds: Command[] = [
    // Assistente
    { id: "chat-open", group: "Assistente", icon: "✦", label: "Abrir o Assistente Pulse", keywords: "chatbot chat ajuda pergunta bot ia", action: () => ctx.openChat() },
    { id: "chat-summary", group: "Assistente", icon: "✦", label: "Pedir um resumo do quadro ao assistente", keywords: "status relatorio visao geral", action: () => ctx.openChat("Resumo do quadro") },
    { id: "chat-next", group: "Assistente", icon: "✦", label: "Perguntar: o que devo fazer agora?", keywords: "proxima tarefa prioridade sugestao", action: () => ctx.openChat("O que devo fazer agora?") },

    // Equipe
    { id: "team-open", group: "Equipe", icon: "👥", label: "Equipe e acessos (membros, papéis e cargos)", keywords: "membros convidar adicionar pessoa permissao admin acesso cargo", action: ctx.openTeam },
    { id: "team-chat", group: "Equipe", icon: "💬", label: "Abrir o chat da equipe", keywords: "conversa mensagem mencionar time", action: ctx.openTeamChat },
    { id: "team-notifs", group: "Equipe", icon: "🔔", label: "Ver notificações", keywords: "avisos mencoes alertas sino", action: ctx.openNotifications },
    ...(ctx.meId ? [{ id: "f-mine", group: "Equipe", icon: "⚑", label: "Mostrar só os meus cartões", keywords: "atribuidos a mim responsavel eu", action: withFilter({ assignee: ctx.meId }) }] : []),
    { id: "f-noone", group: "Equipe", icon: "⚑", label: "Mostrar cartões sem responsável", keywords: "ninguem atribuir livre", action: withFilter({ assignee: "NONE" }) },
    { id: "a-profile", group: "Equipe", icon: "🙂", label: "Editar meu perfil e foto", keywords: "avatar foto nome cargo", action: ctx.openProfile },

    // Cartões
    ...(firstTodo && ctx.canEdit ? [{ id: "card-new", group: "Cartões", icon: "+", label: `Novo cartão em “${firstTodo.name}”`, keywords: "criar adicionar tarefa card", action: () => {
      const el = document.getElementById(`add-${firstTodo.id}`) as HTMLInputElement | null;
      ctx.setView("board");
      requestAnimationFrame(() => { el?.scrollIntoView({ block: "center", inline: "center" }); el?.focus(); });
    } }] : []),
    { id: "card-search", group: "Cartões", icon: "⌕", label: "Buscar nos cartões", keywords: "procurar filtrar texto", action: ctx.focusSearch },

    // Foco
    ...(!ctx.canEdit ? [] : snap.activeFocus
      ? [{ id: "focus-stop", group: "Foco", icon: "■", label: "Encerrar a sessão de foco e salvar o tempo", keywords: "parar timer pomodoro", action: ctx.stopFocus }]
      : next
        ? [{ id: "focus-next", group: "Foco", icon: "⏱", label: `Pomodoro de 25 min em ${taskCode(snap, next.task)} (sugerido)`, keywords: "foco timer iniciar pomodoro proxima", action: () => ctx.startFocus(next.task.id) }]
        : []),

    // Visualização
    { id: "v-board", group: "Visualização", icon: "▦", label: "Ir para o Quadro (Kanban)", keywords: "kanban colunas", action: () => ctx.setView("board") },
    { id: "v-list", group: "Visualização", icon: "☰", label: "Ir para a Lista", keywords: "tabela", action: () => ctx.setView("list") },
    { id: "v-cal", group: "Visualização", icon: "▤", label: "Ir para o Calendário", keywords: "agenda prazos datas", action: () => ctx.setView("calendar") },
    { id: "v-ana", group: "Visualização", icon: "◔", label: "Ir para o Analytics", keywords: "metricas graficos cycle time lead time", action: () => ctx.setView("analytics") },

    // Filtros
    { id: "f-overdue", group: "Filtros", icon: "⚑", label: "Mostrar só os atrasados", keywords: "vencidos prazo", action: withFilter({ dueFilter: "OVERDUE" }) },
    { id: "f-today", group: "Filtros", icon: "⚑", label: "Mostrar os que vencem hoje", keywords: "prazo hoje", action: withFilter({ dueFilter: "TODAY" }) },
    { id: "f-week", group: "Filtros", icon: "⚑", label: "Mostrar os que vencem nos próximos 7 dias", keywords: "semana prazo", action: withFilter({ dueFilter: "NEXT_7" }) },
    { id: "f-nodue", group: "Filtros", icon: "⚑", label: "Mostrar os sem prazo", keywords: "sem data", action: withFilter({ dueFilter: "NO_DUE" }) },
    ...(["URGENT", "HIGH"] as const).map((p) => ({ id: `f-prio-${p}`, group: "Filtros", icon: "⚑", label: `Mostrar prioridade ${PRIORITY_LABEL[p].toLowerCase()}`, keywords: "prioridade importante", action: withFilter({ priority: p }) })),
    ...snap.labels.map((l) => ({ id: `f-label-${l.id}`, group: "Filtros", icon: "⚑", label: `Mostrar etiqueta “${l.name}”`, keywords: "etiqueta label tag", action: withFilter({ labelId: l.id }) })),
    { id: "f-clear", group: "Filtros", icon: "✕", label: "Limpar todos os filtros", keywords: "remover resetar", disabled: JSON.stringify(ctx.filters) === JSON.stringify(INITIAL_FILTERS), action: () => ctx.setFilters(INITIAL_FILTERS) },

    // Quadro
    { id: "b-fav", group: "Quadro", icon: snap.board.favorite ? "★" : "☆", label: snap.board.favorite ? "Remover quadro dos favoritos" : "Favoritar este quadro", keywords: "estrela favorito", action: ctx.toggleFavorite },
    { id: "b-new", group: "Quadro", icon: "+", label: "Criar novo quadro", keywords: "board template modelo", action: ctx.openNewBoard },

    // Pastas
    { id: "fo-new", group: "Pastas", icon: "📁", label: "Criar nova pasta", keywords: "pasta projeto organizar agrupar", action: ctx.newFolder },
    { id: "fo-manage", group: "Pastas", icon: "📁", label: "Organizar pastas e quadros", keywords: "pasta renomear excluir cor mover", action: ctx.openFolders },
    ...ctx.folders.filter((f) => f.id !== snap.board.folderId).map((f) => ({
      id: `fo-move-${f.id}`,
      group: "Pastas",
      icon: "➜",
      label: `Mover este quadro para “${f.name}”`,
      keywords: `pasta mover guardar ${f.kind === "PERSONAL" ? "pessoal" : "projeto"}`,
      action: () => ctx.moveBoardToFolder(f.id),
    })),
    ...(snap.board.folderId ? [{ id: "fo-clear", group: "Pastas", icon: "✕", label: "Tirar este quadro da pasta", keywords: "remover pasta sem", action: () => ctx.moveBoardToFolder(null) }] : []),
    { id: "b-col", group: "Quadro", icon: "+", label: "Criar nova coluna", keywords: "coluna wip", disabled: !ctx.isAdmin, action: ctx.openNewColumn },
    { id: "b-sidebar", group: "Quadro", icon: "◧", label: "Recolher ou expandir a barra lateral", keywords: "sidebar menu lateral", action: ctx.toggleSidebar },
    ...ctx.boards.filter((b) => b.id !== snap.board.id).map((b) => ({ id: `b-go-${b.id}`, group: "Quadro", icon: b.favorite ? "★" : "↪", label: `Trocar para o quadro “${b.name}”`, keywords: `abrir ir ${b.key}`, action: () => ctx.switchBoard(b.id) })),
    { id: "b-activity", group: "Quadro", icon: "≋", label: "Ver atividade do quadro", keywords: "historico log feed", action: ctx.openActivity },
    { id: "b-trash", group: "Quadro", icon: "🗑", label: "Abrir a lixeira", keywords: "excluidos restaurar recuperar", action: ctx.openTrash },
    { id: "b-archived", group: "Quadro", icon: "▣", label: "Ver quadros arquivados", keywords: "arquivo desarquivar", action: ctx.openArchived },
    { id: "b-archive", group: "Quadro", icon: "▣", label: "Arquivar este quadro", keywords: "arquivar esconder", disabled: ctx.boards.length <= 1 || !ctx.isAdmin, action: ctx.archiveBoard },

    // Dados
    { id: "d-json", group: "Dados", icon: "⇩", label: "Exportar backup JSON (assinado com HMAC)", keywords: "backup baixar download exportar", disabled: !ctx.canEdit, action: ctx.exportJson },
    { id: "d-csv", group: "Dados", icon: "⇩", label: "Exportar planilha CSV", keywords: "excel relatorio baixar", action: ctx.exportCsv },
    { id: "d-import", group: "Dados", icon: "⇧", label: "Importar backup JSON", keywords: "restaurar upload carregar", disabled: !ctx.isAdmin, action: ctx.importJson },

    // Aparência
    { id: "t-light", group: "Aparência", icon: "☀", label: "Tema claro", keywords: "light branco", action: () => ctx.setTheme("light") },
    { id: "t-dark", group: "Aparência", icon: "☾", label: "Tema escuro", keywords: "dark noturno preto", action: () => ctx.setTheme("dark") },
    { id: "t-auto", group: "Aparência", icon: "◐", label: "Tema automático (seguir o sistema)", keywords: "auto sistema", action: () => ctx.setTheme("auto") },

    // Conta e ajuda
    { id: "a-password", group: "Conta", icon: "🔒", label: "Alterar senha", keywords: "seguranca trocar senha hash argon2", action: ctx.openChangePassword },
    { id: "a-shortcuts", group: "Conta", icon: "⌨", label: "Ver atalhos de teclado", keywords: "ajuda teclas", action: ctx.openShortcuts },
    { id: "a-logout", group: "Conta", icon: "⎋", label: "Sair da conta", keywords: "logout desconectar", action: ctx.logout },
  ];
  return cmds;
}

/** Cartões entram só quando há busca (por código ou título). */
export function buildTaskCommands(ctx: BoardCommandCtx): Command[] {
  return ctx.snap.tasks.map((t) => ({
    id: `task-${t.id}`,
    group: "Cartões",
    icon: "▭",
    label: `${taskCode(ctx.snap, t)} — ${t.title}`,
    keywords: t.labels.map((l) => l.name).join(" "),
    action: () => ctx.openTask(t.id),
  }));
}

/** Ações que usam o próprio texto digitado. */
export function buildDynamicCommands(ctx: BoardCommandCtx, query: string): Command[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const firstTodo = ctx.snap.columns.find((c) => c.category === "TODO") ?? ctx.snap.columns[0];
  const out: Command[] = [
    { id: "dyn-ask", group: "Assistente", icon: "✦", label: `Perguntar ao assistente: “${q}”`, action: () => ctx.openChat(q) },
  ];
  if (firstTodo && ctx.canEdit) out.push({ id: "dyn-create", group: "Cartões", icon: "+", label: `Criar cartão “${q}” em “${firstTodo.name}”`, action: () => ctx.createTask(q.slice(0, 200), firstTodo.id) });
  out.push({ id: "dyn-filter", group: "Filtros", icon: "⌕", label: `Filtrar cartões por “${q}”`, action: () => { ctx.setFilters({ ...ctx.filters, query: q }); ctx.setView("board"); } });
  return out;
}
