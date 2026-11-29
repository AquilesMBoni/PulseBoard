"use client";
import { useState, type FormEvent } from "react";
import { CATEGORY_LABEL, type Column } from "@/features/board/model";

export function EditColumnModal({
  col,
  onClose,
  onSave,
  onDelete,
}: {
  col: Column;
  onClose: () => void;
  onSave: (v: { id: string; name: string; category: string; wipLimit: number | null }) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(col.name);
  const [category, setCategory] = useState<string>(col.category);
  const [wip, setWip] = useState(col.wipLimit !== null ? String(col.wipLimit) : "");

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-col-title" onClick={onClose}>
      <form
        className="modal-panel"
        style={{ maxWidth: 420 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            id: col.id,
            name: name.trim() || col.name,
            category,
            wipLimit: wip ? Number(wip) : null,
          });
        }}
      >
        <h2 id="edit-col-title" style={{ marginTop: 0 }}>Configurar Coluna</h2>
        <div style={{ display: "grid", gap: "0.75rem" }}>
          <label className="field">
            <span>Nome</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          </label>
          <label className="field">
            <span>Categoria</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Limite WIP (vazio = sem limite)</span>
            <input type="number" min={1} max={99} value={wip} onChange={(e) => setWip(e.target.value)} />
          </label>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem" }}>
            <button type="button" className="danger-btn" onClick={onDelete}>🗑 Arquivar coluna</button>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button type="button" onClick={onClose}>Cancelar</button>
              <button type="submit" className="primary">Salvar</button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
