"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { IconFolder, IconFolderPlus } from "@/components/icons";
import { useAnnouncer } from "@/lib/announcer";
import type { BoardSummary } from "@/features/board/model";
import { COLOR_LABEL, FOLDER_COLORS, groupBoards, type Folder } from "@/features/folders/model";
import { useFolderMutations } from "@/features/folders/useFolders";

/**
 * Organizar pastas e quadros. Em uma tela só: criar, renomear, recolorir e excluir pastas,
 * e dizer em que pasta cada quadro fica. A pasta é pessoal — mover um quadro aqui não muda
 * nada para os outros membros da equipe dele.
 */
export function FoldersModal({ folders, boards, startCreating = false, onClose }: {
  folders: Folder[]; boards: BoardSummary[]; startCreating?: boolean; onClose: () => void;
}) {
  const { announce, alert } = useAnnouncer();
  const { create, update, remove, moveBoard } = useFolderMutations();
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(FOLDER_COLORS[0]);
  const newInput = useRef<HTMLInputElement>(null);
  const groups = groupBoards(folders, boards);

  useEffect(() => {
    if (startCreating) newInput.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, startCreating]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    create.mutate({ name: n, colorToken: color }, {
      onSuccess: () => { announce(`Pasta “${n}” criada.`); setName(""); },
      onError: (err) => alert(err instanceof Error ? err.message : "Não foi possível criar a pasta."),
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="folders-title" onClick={onClose}>
      <div className="modal-panel folders-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="folders-title" style={{ margin: 0 }}>Pastas e quadros</h2>
            <p className="muted-text" style={{ margin: "2px 0 0", fontSize: 13 }}>
              Suas pastas são particulares: a equipe de cada quadro não vê como você se organiza.
            </p>
          </div>
          <button type="button" onClick={onClose} autoFocus={!startCreating}>Fechar ✕</button>
        </div>

        <form className="folders-new" onSubmit={submit}>
          <label className="field" style={{ flex: 1 }}>
            <span>Nova pasta</span>
            <input ref={newInput} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Clientes 2026" maxLength={60} />
          </label>
          <label className="field">
            <span>Cor</span>
            <select value={color} onChange={(e) => setColor(e.target.value)}>
              {FOLDER_COLORS.map((c) => <option key={c} value={c}>{COLOR_LABEL[c]}</option>)}
            </select>
          </label>
          <button type="submit" className="primary" disabled={!name.trim() || create.isPending}>
            <IconFolderPlus width={16} height={16} aria-hidden="true" /> Criar
          </button>
        </form>

        <h3 className="team-section-title">Suas pastas</h3>
        <ul className="folders-list">
          {folders.map((f) => {
            const personal = f.kind === "PERSONAL";
            return (
              <li key={f.id} className="folders-row">
                <span className={`pulse-folder__icon label-${f.colorToken}`} aria-hidden="true"><IconFolder width={16} height={16} /></span>
                <label className="folders-row__name">
                  <span className="sr-only">Nome da pasta {f.name}</span>
                  <input
                    key={`${f.id}-${f.name}`}
                    defaultValue={f.name}
                    maxLength={60}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== f.name) update.mutate({ id: f.id, name: v });
                      else e.target.value = f.name;
                    }}
                  />
                </label>
                <label>
                  <span className="sr-only">Cor da pasta {f.name}</span>
                  <select value={f.colorToken} onChange={(e) => update.mutate({ id: f.id, colorToken: e.target.value })}>
                    {FOLDER_COLORS.map((c) => <option key={c} value={c}>{COLOR_LABEL[c]}</option>)}
                  </select>
                </label>
                <span className="folders-row__count">{f.boardCount} {f.boardCount === 1 ? "quadro" : "quadros"}</span>
                {personal ? (
                  <span className="role-badge" title="Criada no seu cadastro, com o seu nome">pessoal</span>
                ) : (
                  <button
                    type="button"
                    className="danger-btn"
                    onClick={() => {
                      if (window.confirm(`Excluir a pasta “${f.name}”? Os quadros dentro dela ficam sem pasta (nada é apagado).`)) {
                        remove.mutate(f.id, { onSuccess: () => announce(`Pasta “${f.name}” excluída.`) });
                      }
                    }}
                  >
                    Excluir<span className="sr-only"> a pasta {f.name}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <h3 className="team-section-title">Onde fica cada quadro</h3>
        <ul className="folders-list">
          {groups.flatMap((g) => g.boards).map((b) => (
            <li key={b.id} className="folders-row">
              <span className="pulse-folder__icon label-slate" aria-hidden="true"><IconFolder width={16} height={16} /></span>
              <span className="folders-row__name folders-row__board">{b.name}</span>
              <label>
                <span className="sr-only">Pasta do quadro {b.name}</span>
                <select
                  value={b.folderId ?? ""}
                  onChange={(e) => moveBoard.mutate({ boardId: b.id, folderId: e.target.value || null })}
                >
                  <option value="">Sem pasta</option>
                  {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
