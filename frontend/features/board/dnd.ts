import type { Column, Task } from "./model";

export type TaskDrop = { toColumnId: string; afterId: string | null; beforeId: string | null };
export type ColumnDrop = { afterId: string | null; beforeId: string | null };

/** Traduz "soltei A sobre B" em vizinhos (afterId/beforeId) para o servidor calcular a posição. */
export function computeTaskDrop(tasks: Task[], activeId: string, overId: string, overType: "task" | "column"): TaskDrop | null {
  const active = tasks.find((t) => t.id === activeId);
  if (!active) return null;
  let toColumnId = overId;
  if (overType === "task") {
    const over = tasks.find((t) => t.id === overId);
    if (!over) return null;
    toColumnId = over.columnId;
  }
  const others = tasks.filter((t) => t.columnId === toColumnId && t.id !== activeId);
  if (overType === "column") return { toColumnId, afterId: others.at(-1)?.id ?? null, beforeId: null }; // fim da coluna

  const idx = others.findIndex((t) => t.id === overId);
  const inColumn = tasks.filter((t) => t.columnId === toColumnId);
  const movingDown = active.columnId === toColumnId && inColumn.findIndex((t) => t.id === activeId) < inColumn.findIndex((t) => t.id === overId);
  return movingDown
    ? { toColumnId, afterId: overId, beforeId: others[idx + 1]?.id ?? null }
    : { toColumnId, afterId: others[idx - 1]?.id ?? null, beforeId: overId };
}

export function computeColumnDrop(columns: Column[], activeId: string, overId: string): ColumnDrop | null {
  const from = columns.findIndex((c) => c.id === activeId);
  const to = columns.findIndex((c) => c.id === overId);
  if (from < 0 || to < 0 || from === to) return null;
  const next = [...columns];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return { afterId: next[to - 1]?.id ?? null, beforeId: next[to + 1]?.id ?? null };
}
