"use client";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AddCard } from "@/components/AddCard";
import { CardView } from "@/components/CardView";
import { tasksOf, type Column, type MoveVars, type Snapshot } from "@/features/board/model";

type Props = {
  snap: Snapshot;
  col: Column;
  colIdx: number;
  columns: Column[];
  visibleTasks: Snapshot["tasks"];
  onMoveColumn: (v: { colId: string; afterId: string | null; beforeId: string | null }) => void;
  onMoveTask: (v: MoveVars) => void;
  onEditCol: (c: Column) => void;
  onOpenTask: (taskId: string) => void;
  onFocusTask: (taskId: string) => void;
  canEdit?: boolean;
  isAdmin?: boolean;
};

/** Coluna ordenável (arrastar pela alça ⠿ ou pelos botões ← →) que também recebe cartões. */
export function BoardColumn({ snap, col, colIdx, columns, visibleTasks, onMoveColumn, onMoveTask, onEditCol, onOpenTask, onFocusTask, canEdit = true, isAdmin = true }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: col.id,
    data: { type: "column" },
    disabled: !isAdmin,
  });
  const list = tasksOf(visibleTasks, col.id);
  const fullCount = tasksOf(snap.tasks, col.id).length;
  const over = col.wipLimit !== null && fullCount > col.wipLimit;
  const atLimit = col.wipLimit !== null && fullCount === col.wipLimit;
  const wipState = over ? "over" : atLimit ? "at" : "ok";

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }}
      className={`col ${isOver ? "col-drop-active" : ""}`}
      data-category={col.category}
      aria-labelledby={`h-${col.id}`}
    >
                <div className="col-header">
                  <h2 id={`h-${col.id}`} className="pulse-col__title">
                    <span className="pulse-col__dot" aria-hidden="true" />
                    <span>{col.name}</span>
                    <span className={`pulse-wip ${wipState === "over" ? "pulse-wip--over" : wipState === "at" ? "pulse-wip--at" : ""}`}>
                      {fullCount}{col.wipLimit !== null && `/${col.wipLimit}`}
                      {wipState === "over" && " · Limite excedido"}
                      {wipState === "at" && " · No limite"}
                    </span>
                  </h2>

                  {isAdmin && <div className="col-controls">
                    <button
                      type="button"
                      ref={setActivatorNodeRef}
                      className="drag-handle"
                      aria-label={`Arrastar coluna ${col.name}. Espaço ou Enter para pegar, setas para mover.`}
                      {...attributes}
                      {...listeners}
                    >
                      ⠿
                    </button>
                    <button
                      type="button"
                      disabled={colIdx === 0}
                      aria-label={`Mover coluna ${col.name} para esquerda`}
                      onClick={() =>
                        onMoveColumn({
                          colId: col.id,
                          afterId: columns[colIdx - 2]?.id ?? null,
                          beforeId: columns[colIdx - 1].id,
                        })
                      }
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={colIdx === columns.length - 1}
                      aria-label={`Mover coluna ${col.name} para direita`}
                      onClick={() =>
                        onMoveColumn({
                          colId: col.id,
                          afterId: columns[colIdx + 1].id,
                          beforeId: columns[colIdx + 2]?.id ?? null,
                        })
                      }
                    >
                      →
                    </button>
                    <button
                      type="button"
                      aria-label={`Configurar coluna ${col.name}`}
                      onClick={() => onEditCol(col)}
                    >
                      ⚙
                    </button>
                  </div>}
                </div>


      <SortableContext items={list.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, minHeight: "2rem" }}>
          {list.map((t, i) => (
            <li key={t.id}>
              <CardView
                snap={snap}
                task={t}
                index={i}
                list={list}
                onMove={(toColumnId, afterId, beforeId) => onMoveTask({ taskId: t.id, toColumnId, afterId, beforeId })}
                onOpen={() => onOpenTask(t.id)}
                onFocus={() => onFocusTask(t.id)}
                canEdit={canEdit}
              />
            </li>
          ))}
        </ul>
      </SortableContext>

      {list.length === 0 && (
          <p className="pulse-empty">
            {fullCount > 0 ? "Nenhum cartão corresponde aos filtros." : "Sem cartões. Adicione um abaixo ou arraste outro para cá."}
          </p>
      )}

      {canEdit && <AddCard boardId={snap.board.id} column={col} />}
    </section>
  );
}
