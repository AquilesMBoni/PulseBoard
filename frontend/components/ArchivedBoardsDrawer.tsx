"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import type { BoardSummary } from "@/features/board/model";

export function ArchivedBoardsDrawer({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const closeRef = useRef<HTMLButtonElement>(null);

  const { data: archived = [], isPending } = useQuery({
    queryKey: ["boards-archived"],
    queryFn: () => api<BoardSummary[]>("/boards?archived=true"),
  });
  const unarchive = useMutation({
    mutationFn: (id: string) => api<BoardSummary>(`/boards/${id}`, { method: "PATCH", body: JSON.stringify({ archived: false }) }),
    onSuccess: (b) => {
      announce(`Quadro ${b.name} desarquivado.`);
      qc.invalidateQueries({ queryKey: ["boards"] });
      qc.invalidateQueries({ queryKey: ["boards-archived"] });
    },
    onError: () => alert("Não foi possível desarquivar o quadro."),
  });

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
      <div className="modal-backdrop drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="archived-title" onClick={onClose}>
        <div className="modal-panel drawer-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2 id="archived-title" style={{ margin: 0 }}>📦 Quadros arquivados</h2>
            <button type="button" ref={closeRef} onClick={onClose}>Fechar ✕</button>
          </div>
        {isPending ? (
          <p>Carregando...</p>
        ) : archived.length === 0 ? (
          <p className="code">Nenhum quadro arquivado.</p>
        ) : (
          <ul className="trash-list">
            {archived.map((b) => (
              <li key={b.id} className="trash-item">
                <div><strong>{b.name}</strong> <span className="code">({b.key})</span></div>
                <button type="button" disabled={unarchive.isPending} onClick={() => unarchive.mutate(b.id)} aria-label={`Desarquivar ${b.name}`}>
                  Desarquivar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
