"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { translateActivity } from "@/components/TaskDetailModal";
import { api } from "@/lib/api";
import { taskCode, type ActivityLog, type Snapshot } from "@/features/board/model";

const PAGE = 30;

/** Feed de atividades do quadro, mais recentes primeiro, com paginação por cursor (epoch ms do último item). */
export function ActivityDrawer({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  const boardId = snap.board.id;
  const closeRef = useRef<HTMLButtonElement>(null);

  const q = useInfiniteQuery({
    queryKey: ["board-activity", boardId],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) => api<ActivityLog[]>(`/boards/${boardId}/activity?limit=${PAGE}${pageParam ? `&before=${pageParam}` : ""}`),
    getNextPageParam: (last) => (last.length < PAGE ? undefined : new Date(last[last.length - 1].createdAt).getTime()),
  });

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const items = q.data?.pages.flat() ?? [];
  const columnName = (id?: string) => snap.columns.find((c) => c.id === id)?.name ?? "coluna removida";

  function detail(a: ActivityLog): string {
    try {
      const p = JSON.parse(a.payloadJson) as Record<string, string>;
      if (a.type === "MOVED" && p.from && p.to) return `${columnName(p.from)} → ${columnName(p.to)}`;
    } catch { /* payload livre: sem detalhe */ }
    return "";
  }
  function who(a: ActivityLog): string {
    const t = snap.tasks.find((x) => x.id === a.taskId);
    return t ? `${taskCode(snap, t)} ${t.title}` : "Cartão removido ou na lixeira";
  }

  return (
      <div className="modal-backdrop drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="activity-title" onClick={onClose}>
        <div className="modal-panel drawer-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2 id="activity-title" style={{ margin: 0 }}>🕘 Atividade do quadro</h2>
            <button type="button" ref={closeRef} onClick={onClose}>Fechar ✕</button>
          </div>

        {q.isPending ? (
          <p>Carregando atividades...</p>
        ) : q.isError ? (
          <p role="alert">Não foi possível carregar as atividades.</p>
        ) : items.length === 0 ? (
          <p className="code">Nenhuma atividade registrada ainda.</p>
        ) : (
          <ul className="trash-list">
            {items.map((a) => (
              <li key={a.id} className="trash-item">
                <div>
                  <strong>{translateActivity(a.type)}</strong>
                  {detail(a) && <span> · {detail(a)}</span>}
                  <div className="code">{who(a)}</div>
                  <time className="code" dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString("pt-BR")}</time>
                </div>
              </li>
            ))}
          </ul>
        )}

        {q.hasNextPage && (
          <button type="button" style={{ marginTop: "0.75rem" }} disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {q.isFetchingNextPage ? "Carregando..." : "Carregar mais"}
          </button>
        )}
      </div>
    </div>
  );
}
