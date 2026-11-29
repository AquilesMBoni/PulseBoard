"use client";
import {
  closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { BoardColumn } from "@/components/BoardColumn";
import { computeColumnDrop, computeTaskDrop } from "@/features/board/dnd";
import { taskCode, type Column, type MoveVars, type Snapshot } from "@/features/board/model";

type Props = {
  canEdit?: boolean;
  isAdmin?: boolean;
  snap: Snapshot;
  visibleTasks: Snapshot["tasks"];
  onMoveTask: (v: MoveVars) => void;
  onMoveColumn: (v: { colId: string; afterId: string | null; beforeId: string | null }) => void;
  onEditCol: (c: Column) => void;
  onNewCol: () => void;
  onOpenTask: (taskId: string) => void;
  onFocusTask: (taskId: string) => void;
};

// Colunas só colidem com colunas; cartões colidem com cartões e colunas (coluna vazia).
const collision: CollisionDetection = (args) =>
  closestCorners({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => args.active.data.current?.type !== "column" || c.data.current?.type === "column"),
  });

const STEP = 316 + 20; // largura da coluna + espaço entre colunas

export function BoardCanvas({ snap, visibleTasks, onMoveTask, onMoveColumn, onEditCol, onNewCol, onOpenTask, onFocusTask, canEdit = true, isAdmin = true }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);

  // Rolagem lateral com setas + "névoa" nas bordas quando há colunas fora da tela
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false, first: 1, last: snap.columns.length });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    const cols = Array.from(el.querySelectorAll<HTMLElement>(":scope > .col:not(.col-new)"));
    const box = el.getBoundingClientRect();
    const visible = cols.map((c, i) => ({ i, r: c.getBoundingClientRect() })).filter(({ r }) => r.right > box.left + 40 && r.left < box.right - 40);
    setEdges({ left, right, first: (visible[0]?.i ?? 0) + 1, last: (visible[visible.length - 1]?.i ?? cols.length - 1) + 1 });
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", measure); ro.disconnect(); };
  }, [measure, snap.columns.length]);
  const scrollCols = (dir: -1 | 1) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.current?.scrollBy({ left: dir * STEP, behavior: reduce ? "auto" : "smooth" });
  };
  const overflow = edges.left || edges.right;
  // Mouse com distância mínima (não rouba o clique), toque com atraso (não rouba a rolagem), teclado nativo do dnd-kit.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const nameOf = (id: string | number) => {
    const t = snap.tasks.find((x) => x.id === id);
    if (t) return `${taskCode(snap, t)} ${t.title}`;
    return `coluna ${snap.columns.find((c) => c.id === id)?.name ?? ""}`;
  };
  // A confirmação do movimento é anunciada pelo Optimistic UI (useMoveTask); aqui só o durante o arrasto.
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Pegou ${nameOf(active.id)}. Use as setas para mover, Espaço para soltar e Esc para cancelar.`,
    onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} sobre ${nameOf(over.id)}.` : undefined),
    onDragEnd: () => undefined,
    onDragCancel: ({ active }) => `Movimento de ${nameOf(active.id)} cancelado.`,
  };

  function handleEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    if (active.data.current?.type === "column") {
      const d = computeColumnDrop(snap.columns, String(active.id), String(over.id));
      if (d) onMoveColumn({ colId: String(active.id), ...d });
      return;
    }
    const d = computeTaskDrop(snap.tasks, String(active.id), String(over.id), over.data.current?.type === "column" ? "column" : "task");
    if (d) onMoveTask({ taskId: String(active.id), ...d });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: "Para arrastar, pressione Espaço ou Enter. Setas movem, Espaço solta, Esc cancela. Há também botões de mover em cada item." },
      }}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragEnd={handleEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={snap.columns.map((c) => c.id)} strategy={horizontalListSortingStrategy}>
        <div className={`board-viewport ${edges.left ? "has-left" : ""} ${edges.right ? "has-right" : ""} ${overflow ? "has-overflow" : ""}`}>
        {overflow && (
          <>
            <p className="board-pager" aria-hidden="true">Colunas {edges.first}–{edges.last} de {snap.columns.length}</p>
            <div className="board-arrows">
              <button type="button" className="board-arrow board-arrow--left" onClick={() => scrollCols(-1)} disabled={!edges.left}
                aria-controls="board-scroller" aria-label={`Mostrar colunas à esquerda (vendo ${edges.first} a ${edges.last} de ${snap.columns.length})`}>
                <IconChevronLeft width={22} height={22} />
              </button>
              <button type="button" className="board-arrow board-arrow--right" onClick={() => scrollCols(1)} disabled={!edges.right}
                aria-controls="board-scroller" aria-label={`Mostrar colunas à direita (vendo ${edges.first} a ${edges.last} de ${snap.columns.length})`}>
                <IconChevronRight width={22} height={22} />
              </button>
            </div>
          </>
        )}
        <span className="board-fog board-fog--left" aria-hidden="true" />
        <span className="board-fog board-fog--right" aria-hidden="true" />
        <div className="board" id="board-scroller" ref={scroller} style={{ "--fog-l": edges.left ? "72px" : "0px", "--fog-r": edges.right ? "72px" : "0px" } as CSSProperties}>
          {snap.columns.map((col, colIdx) => (
            <BoardColumn
              key={col.id}
              snap={snap}
              col={col}
              colIdx={colIdx}
              columns={snap.columns}
              visibleTasks={visibleTasks}
              onMoveColumn={onMoveColumn}
              onMoveTask={onMoveTask}
              onEditCol={onEditCol}
              onOpenTask={onOpenTask}
              onFocusTask={onFocusTask}
              canEdit={canEdit}
              isAdmin={isAdmin}
            />
          ))}
          {isAdmin && (
            <div className="col col-new">
              <button type="button" style={{ width: "100%" }} onClick={onNewCol}>+ Nova coluna</button>
            </div>
          )}
        </div>
        </div>
      </SortableContext>
      <DragOverlay>{activeId ? <div className="card card-overlay">{nameOf(activeId)}</div> : null}</DragOverlay>
    </DndContext>
  );
}
