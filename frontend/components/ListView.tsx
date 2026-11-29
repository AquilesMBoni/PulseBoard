"use client";
import { useState } from "react";
import {
  PRIORITY_LABEL,
  taskCode,
  todayIso,
  type Snapshot,
  type Task,
} from "@/features/board/model";

type SortKey = "number" | "priority" | "dueDate" | "column";
const PRIO_WEIGHT: Record<string, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

export function ListView({
  snap,
  tasks,
  onOpenTask,
  onMoveColumn,
  onFocusTask,
}: {
  snap: Snapshot;
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  onMoveColumn: (taskId: string, toColumnId: string) => void;
  onFocusTask: (taskId: string) => void;
}) {
  const [sortBy, setSortBy] = useState<SortKey>("number");
  const [asc, setAsc] = useState(true);
  const today = todayIso();

  function toggleSort(key: SortKey) {
    if (sortBy === key) setAsc(!asc);
    else {
      setSortBy(key);
      setAsc(true);
    }
  }

  const colOrder = new Map(snap.columns.map((c, idx) => [c.id, idx]));

  const sorted = [...tasks].sort((a, b) => {
    let cmp = 0;
    if (sortBy === "number") cmp = a.number - b.number;
    else if (sortBy === "priority") cmp = (PRIO_WEIGHT[b.priority] ?? 0) - (PRIO_WEIGHT[a.priority] ?? 0);
    else if (sortBy === "dueDate") cmp = (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31");
    else if (sortBy === "column") cmp = (colOrder.get(a.columnId) ?? 0) - (colOrder.get(b.columnId) ?? 0);
    return asc ? cmp : -cmp;
  });

  if (sorted.length === 0) {
    return <p style={{ padding: "1.5rem" }}>Nenhum cartão corresponde aos filtros atuais.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th><button type="button" className="th-btn" onClick={() => toggleSort("number")}>Código</button></th>
            <th>Título & Subtarefas</th>
            <th><button type="button" className="th-btn" onClick={() => toggleSort("column")}>Coluna</button></th>
            <th><button type="button" className="th-btn" onClick={() => toggleSort("priority")}>Prioridade</button></th>
            <th>Etiquetas</th>
            <th><button type="button" className="th-btn" onClick={() => toggleSort("dueDate")}>Prazo</button></th>
            <th>Estimativa / Foco</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((t) => {
            const code = taskCode(snap, t);
            const doneSubs = t.subtasks.filter((s) => s.done).length;
            const isOverdue = t.dueDate && t.dueDate < today && !t.completedAt;
            return (
              <tr key={t.id}>
                <td className="code">{code}</td>
                <td>
                  <button type="button" className="link-btn" onClick={() => onOpenTask(t)}>
                    {t.title}
                  </button>
                  {t.subtasks.length > 0 && (
                    <span className="code" style={{ display: "block" }}>
                      Checklist: {doneSubs}/{t.subtasks.length}
                    </span>
                  )}
                </td>
                <td>
                  <label className="sr-only" htmlFor={`list-col-${t.id}`}>Coluna de {code}</label>
                  <select
                    id={`list-col-${t.id}`}
                    value={t.columnId}
                    onChange={(e) => onMoveColumn(t.id, e.target.value)}
                  >
                    {snap.columns.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <span className={`prio-badge prio-${t.priority}`}>
                    {PRIORITY_LABEL[t.priority] ?? t.priority}
                  </span>
                </td>
                <td>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                    {t.labels.map((l) => (
                      <span key={l.id} className={`label-chip label-${l.colorToken}`}>{l.name}</span>
                    ))}
                  </div>
                </td>
                <td>
                  {t.dueDate ? (
                    <span className={isOverdue ? "wip-over" : "code"}>
                      {t.dueDate.split("-").reverse().join("/")}{isOverdue ? " · Atrasada" : ""}
                    </span>
                  ) : (
                    <span className="code">—</span>
                  )}
                </td>
                <td className="code">
                  {t.estimateMinutes ? `${t.estimateMinutes}m est.` : "—"} · {t.focusedMinutes}m foco
                </td>
                <td>
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    <button type="button" onClick={() => onOpenTask(t)}>Editar</button>
                    <button type="button" onClick={() => onFocusTask(t.id)} aria-label={`Focar em ${code}`}>⏱</button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
