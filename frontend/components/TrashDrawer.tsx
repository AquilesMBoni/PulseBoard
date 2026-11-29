"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import { CATEGORY_LABEL, taskCode, type Column, type Snapshot, type Task } from "@/features/board/model";

export function TrashDrawer({ snap, onClose }: { snap: Snapshot; onClose: () => void }) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const boardId = snap.board.id;
  const [tab, setTab] = useState<"tasks" | "columns">("tasks");

  const { data: deletedTasks = [], isPending: loadingTasks } = useQuery({
    queryKey: ["trash-tasks", boardId],
    queryFn: () => api<Task[]>(`/boards/${boardId}/tasks/trash`),
  });

  const { data: deletedCols = [], isPending: loadingCols } = useQuery({
    queryKey: ["trash-columns", boardId],
    queryFn: () => api<Column[]>(`/boards/${boardId}/columns/trash`),
  });

  const restoreTask = useMutation({
    mutationFn: (id: string) => api(`/tasks/${id}/restore`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      qc.invalidateQueries({ queryKey: ["trash-tasks", boardId] });
      announce("Cartão restaurado para o quadro.");
    },
    onError: () => alert("Não foi possível restaurar o cartão."),
  });

  const permanentDeleteTask = useMutation({
    mutationFn: (id: string) => api(`/tasks/${id}/permanent`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["trash-tasks", boardId] });
      announce("Cartão excluído definitivamente.");
    },
  });

  const restoreCol = useMutation({
    mutationFn: (id: string) => api(`/columns/${id}/restore`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      qc.invalidateQueries({ queryKey: ["trash-columns", boardId] });
      qc.invalidateQueries({ queryKey: ["trash-tasks", boardId] });
      announce("Coluna e cartões vinculados restaurados.");
    },
    onError: () => alert("Não foi possível restaurar a coluna."),
  });

  return (
      <div className="modal-backdrop drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="trash-title" onClick={onClose}>
        <div className="modal-panel drawer-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2 id="trash-title" style={{ margin: 0 }}>🗑 Lixeira do Quadro</h2>
            <button type="button" onClick={onClose}>Fechar ✕</button>
          </div>

        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "tasks"}
            className={tab === "tasks" ? "primary" : ""}
            onClick={() => setTab("tasks")}
          >
            Cartões ({deletedTasks.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "columns"}
            className={tab === "columns" ? "primary" : ""}
            onClick={() => setTab("columns")}
          >
            Colunas ({deletedCols.length})
          </button>
        </div>

        {tab === "tasks" ? (
          loadingTasks ? (
            <p>Carregando lixeira...</p>
          ) : deletedTasks.length === 0 ? (
            <p className="code">Nenhum cartão excluído na lixeira.</p>
          ) : (
            <ul className="trash-list">
              {deletedTasks.map((t) => (
                <li key={t.id} className="trash-item">
                  <div>
                    <span className="code">{taskCode(snap, t)}</span>
                    <div><strong>{t.title}</strong></div>
                  </div>
                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    <button type="button" className="primary" onClick={() => restoreTask.mutate(t.id)}>
                      Restaurar
                    </button>
                    <button type="button" className="danger-btn" onClick={() => permanentDeleteTask.mutate(t.id)}>
                      Excluir definitivo
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : loadingCols ? (
          <p>Carregando colunas...</p>
        ) : deletedCols.length === 0 ? (
          <p className="code">Nenhuma coluna excluída na lixeira.</p>
        ) : (
          <ul className="trash-list">
            {deletedCols.map((c) => (
              <li key={c.id} className="trash-item">
                <div>
                  <strong>{c.name}</strong>
                  <div className="code">Categoria: {CATEGORY_LABEL[c.category] ?? c.category}</div>
                </div>
                <button type="button" className="primary" onClick={() => restoreCol.mutate(c.id)}>
                  Restaurar coluna
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
