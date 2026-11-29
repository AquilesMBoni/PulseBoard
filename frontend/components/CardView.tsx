"use client";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CSSProperties } from "react";
import { PriorityIcon } from "@/components/icons";
import { Avatar } from "@/components/Avatar";
import { useTeamCtx } from "@/features/team/TeamContext";
import { wasJustCompleted } from "@/features/board/recent";
import { PRIORITY_LABEL, taskCode, todayIso, type Snapshot, type Task } from "@/features/board/model";

// Tokens antigos de etiqueta continuam válidos
const LABEL_FAMILY: Record<string, string> = { emerald: "green", sky: "cyan" };
const MAX_LABELS = 2;

function dueInfo(task: Task) {
  if (!task.dueDate) return null;
  const dm = `${task.dueDate.slice(8, 10)}/${task.dueDate.slice(5, 7)}`;
  if (task.completedAt) return { text: dm, tone: "" };
  const today = todayIso();
  if (task.dueDate < today) return { text: `Atrasada · ${dm}`, tone: "overdue" };
  if (task.dueDate === today) return { text: "Hoje", tone: "today" };
  return { text: dm, tone: "" };
}

export function CardView({
  snap, task, index, list, onMove, onOpen, onFocus, canEdit = true,
}: {
  canEdit?: boolean;
  snap: Snapshot;
  task: Task;
  index: number;
  list: Task[];
  onMove: (col: string, after: string | null, before: string | null) => void;
  onOpen: () => void;
  onFocus: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: "task", columnId: task.columnId },
    disabled: !canEdit,
  });
  const { byId, meId } = useTeamCtx();
  const assignee = task.assigneeId ? byId.get(task.assigneeId) : undefined;
  const code = taskCode(snap, task);
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const totalSubs = task.subtasks.length;
  const pct = totalSubs === 0 ? 0 : Math.round((doneSubs / totalSubs) * 100);
  const due = dueInfo(task);
  const shown = task.labels.slice(0, MAX_LABELS);
  const hidden = task.labels.slice(MAX_LABELS);
  const prio = task.priority.toLowerCase();

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`pulse-card ${isDragging ? "pulse-card--dragging" : ""} ${wasJustCompleted(task.id) ? "pulse-card--celebrate" : ""}`}
      data-task-id={task.id}
    >
      {/* 1. Código e prioridade */}
      <div className="pulse-card__top">
        <span className="pulse-card__id">{code}</span>
        <span className={`pulse-badge pulse-badge--${prio}`}>
          <PriorityIcon priority={task.priority} />
          {PRIORITY_LABEL[task.priority] ?? task.priority}
        </span>
        {canEdit && <button
          type="button"
          ref={setActivatorNodeRef}
          className="drag-handle"
          aria-label={`Arrastar ${code}. Espaço ou Enter para pegar, setas para mover.`}
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>}
      </div>

      {/* 2. Título (no máximo duas linhas; o nome acessível continua completo) */}
      <button type="button" className="pulse-card__title" onClick={onOpen}>
        {task.title}
      </button>

      {/* 3. Até duas etiquetas + indicador +N */}
      {task.labels.length > 0 && (
        <div className="pulse-card__labels">
          {shown.map((l) => (
            <span key={l.id} className={`pulse-label pulse-label--${LABEL_FAMILY[l.colorToken] ?? l.colorToken}`}>{l.name}</span>
          ))}
          {hidden.length > 0 && (
            <span className="pulse-label__overflow" title={hidden.map((l) => l.name).join(", ")}>
              +{hidden.length}
              <span className="sr-only"> etiquetas: {hidden.map((l) => l.name).join(", ")}</span>
            </span>
          )}
        </div>
      )}

      {/* 4. Prazo e progresso das subtarefas */}
      {(due || totalSubs > 0 || assignee) && (
        <div className="pulse-card__footer">
          {due && (
            <time className={`pulse-card__due ${due.tone ? `pulse-card__due--${due.tone}` : ""}`} dateTime={task.dueDate ?? undefined}>
              {due.text}
            </time>
          )}
          {totalSubs > 0 && (
            <span className="pulse-card__subtasks">
              <span className="sr-only">Subtarefas concluídas: </span>
              {doneSubs}/{totalSubs}
              <span className="pulse-card__progress" aria-hidden="true">
                <span style={{ "--progress": `${pct}%` } as CSSProperties} />
              </span>
            </span>
          )}
          {assignee && (
            <span className="pulse-card__assignee" title={`Responsável: ${assignee.displayName}`}>
              <Avatar id={assignee.userId} name={assignee.displayName} src={assignee.avatar} size={26} />
              <span className="sr-only">Responsável: {assignee.userId === meId ? "você" : assignee.displayName}</span>
            </span>
          )}
        </div>
      )}

      {/* Alternativas completas ao arrasto (WCAG 2.5.7) */}
      {canEdit && <div className="pulse-card__actions">
        <button
          type="button"
          disabled={index === 0}
          aria-label={`Mover ${code} para cima`}
          onClick={() => onMove(task.columnId, list[index - 2]?.id ?? null, list[index - 1].id)}
        >
          ↑
        </button>
        <button
          type="button"
          disabled={index === list.length - 1}
          aria-label={`Mover ${code} para baixo`}
          onClick={() => onMove(task.columnId, list[index + 1].id, list[index + 2]?.id ?? null)}
        >
          ↓
        </button>
        <label className="sr-only" htmlFor={`mv-${task.id}`}>Mover {code} para a coluna</label>
        <select id={`mv-${task.id}`} value={task.columnId} onChange={(e) => onMove(e.target.value, null, null)}>
          {snap.columns.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button type="button" aria-label={`Iniciar foco em ${code}`} onClick={onFocus}>⏱</button>
      </div>}
    </article>
  );
}
