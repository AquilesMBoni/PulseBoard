export type Role = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export type BoardSummary = {
  id: string;
  name: string;
  key: string;
  nextTaskNumber: number;
  /** Favorito é pessoal (cada membro tem o seu). */
  favorite: boolean;
  /** Papel de quem está logado neste quadro. */
  role?: Role | null;
  ownerId?: string;
  memberCount?: number;
  /** Pasta em que ESTA pessoa guardou o quadro (null = sem pasta). */
  folderId?: string | null;
  archivedAt?: string | null;
};

export type Column = {
  id: string;
  boardId: string;
  name: string;
  position: string;
  category: "TODO" | "DOING" | "DONE";
  wipLimit: number | null;
  version: number;
};

export type Label = {
  id: string;
  boardId: string;
  name: string;
  colorToken: string;
};

export type Subtask = {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  position: number;
};

export type Task = {
  id: string;
  boardId: string;
  columnId: string;
  number: number;
  title: string;
  descriptionMd: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate: string | null;
  estimateMinutes: number | null;
  position: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  labels: Label[];
  subtasks: Subtask[];
  focusedMinutes: number;
  /** Responsável (membro do quadro) ou null. */
  assigneeId?: string | null;
};

export type FocusSession = {
  id: string;
  userId: string;
  taskId: string;
  kind: "POMODORO" | "STOPWATCH";
  plannedSeconds: number | null;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
};

export type ActivityLog = {
  id: string;
  boardId: string;
  taskId: string;
  actorId: string;
  type: string;
  payloadJson: string;
  createdAt: string;
};

export type Snapshot = {
  board: BoardSummary;
  columns: Column[];
  tasks: Task[];
  labels: Label[];
  activeFocus: FocusSession | null;
  myRole?: Role;
};

export type AnalyticsData = {
  totalTasks: number;
  doneTasks: number;
  overdueTasks: number;
  completionRate: number;
  avgCycleTimeHours: number | null;
  avgLeadTimeHours: number | null;
  totalFocusedMinutes: number;
  byColumn: { columnId: string; name: string; category: string; count: number; wipLimit: number | null }[];
  byPriority: { priority: string; count: number }[];
  from: string | null;
  to: string | null;
  weekly: WeeklyPoint[];
};

export type WeeklyPoint = { weekStart: string; completed: number; created: number; avgCycleHours: number | null; focusedMinutes: number };

export type Me = { id: string; email: string; displayName: string; timezone: string; themePref: string; avatar?: string | null };

export type MoveVars = {
  taskId: string;
  toColumnId: string;
  afterId: string | null;
  beforeId: string | null;
};

export type FilterState = {
  query: string;
  priority: string;
  labelId: string;
  dueFilter: "ALL" | "OVERDUE" | "TODAY" | "NEXT_7" | "NO_DUE";
  /** Responsável: id de um membro, "NONE" (sem responsável) ou ausente (todos). */
  assignee?: string;
};

export const INITIAL_FILTERS: FilterState = {
  query: "",
  priority: "ALL",
  labelId: "ALL",
  dueFilter: "ALL",
};

export function applyMove(s: Snapshot, v: MoveVars): Snapshot {
  const moving = s.tasks.find((t) => t.id === v.taskId);
  if (!moving) return s;
  const rest = s.tasks.filter((t) => t.id !== v.taskId);
  const moved = { ...moving, columnId: v.toColumnId };
  const anchor = v.afterId
    ? rest.findIndex((t) => t.id === v.afterId) + 1
    : v.beforeId
      ? rest.findIndex((t) => t.id === v.beforeId)
      : lastIndexInColumn(rest, v.toColumnId) + 1;
  return { ...s, tasks: [...rest.slice(0, anchor), moved, ...rest.slice(anchor)] };
}

function lastIndexInColumn(tasks: Task[], columnId: string) {
  for (let i = tasks.length - 1; i >= 0; i--) {
    if (tasks[i].columnId === columnId) return i;
  }
  return tasks.length - 1;
}

export const taskCode = (s: Snapshot, t: Task) => (t.number > 0 ? `${s.board.key}-${t.number}` : "Novo");

export const PRIORITY_LABEL: Record<string, string> = {
  LOW: "Baixa",
  MEDIUM: "Média",
  HIGH: "Alta",
  URGENT: "Urgente",
};

export const CATEGORY_LABEL: Record<string, string> = {
  TODO: "A fazer",
  DOING: "Em andamento",
  DONE: "Concluído",
};

export const LABEL_COLORS = [
  { token: "slate", name: "Cinza" },
  { token: "blue", name: "Azul" },
  { token: "indigo", name: "Índigo" },
  { token: "violet", name: "Violeta" },
  { token: "cyan", name: "Ciano" },
  { token: "teal", name: "Verde-azulado" },
  { token: "green", name: "Verde" },
  { token: "amber", name: "Âmbar" },
  { token: "orange", name: "Laranja" },
  { token: "rose", name: "Rosa" },
] as const;

export const tasksOf = (tasks: Task[], columnId: string) => tasks.filter((t) => t.columnId === columnId);

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function filterTasks(snap: Snapshot, filters: FilterState): Task[] {
  const q = filters.query.trim().toLowerCase();
  const today = todayIso();
  const next7 = addDaysIso(7);

  return snap.tasks.filter((t) => {
    if (q) {
      const code = taskCode(snap, t).toLowerCase();
      const hitTitle = t.title.toLowerCase().includes(q);
      const hitCode = code.includes(q);
      const hitDesc = (t.descriptionMd ?? "").toLowerCase().includes(q);
      if (!hitTitle && !hitCode && !hitDesc) return false;
    }
    if (filters.priority !== "ALL" && t.priority !== filters.priority) {
      return false;
    }
    if (filters.labelId !== "ALL" && !t.labels.some((l) => l.id === filters.labelId)) {
      return false;
    }
    if (filters.assignee) {
      if (filters.assignee === "NONE" ? !!t.assigneeId : t.assigneeId !== filters.assignee) return false;
    }
    if (filters.dueFilter !== "ALL") {
      if (filters.dueFilter === "NO_DUE" && t.dueDate !== null) return false;
      if (filters.dueFilter === "OVERDUE" && (!t.dueDate || t.dueDate >= today || t.completedAt !== null)) return false;
      if (filters.dueFilter === "TODAY" && t.dueDate !== today) return false;
      if (filters.dueFilter === "NEXT_7" && (!t.dueDate || t.dueDate < today || t.dueDate > next7)) return false;
    }
    return true;
  });
}
