"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import {
  LABEL_COLORS,
  PRIORITY_LABEL,
  taskCode,
  type ActivityLog,
  type Snapshot,
  type Subtask,
  type Task,
} from "@/features/board/model";
import { MarkdownPreview } from "./MarkdownPreview";
import { Avatar } from "./Avatar";
import { useTeamCtx } from "@/features/team/TeamContext";
import { atLeast } from "@/features/team/model";

export function TaskDetailModal({
  snap,
  task,
  onClose,
  onStartFocus,
}: {
  snap: Snapshot;
  task: Task;
  onClose: () => void;
  onStartFocus: (taskId: string) => void;
}) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const { members, byId, meId, canEdit } = useTeamCtx();
  const assignable = members.filter((m) => atLeast(m.role, "MEMBER"));
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? "");
  const boardId = snap.board.id;
  const code = taskCode(snap, task);

  const [title, setTitle] = useState(task.title);
  const [priority, setPriority] = useState(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [estimate, setEstimate] = useState(task.estimateMinutes ? String(task.estimateMinutes) : "");
  const [descriptionMd, setDescriptionMd] = useState(task.descriptionMd ?? "");
  const [mdTab, setMdTab] = useState<"write" | "preview">(canEdit ? "write" : "preview");
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>(task.labels.map((l) => l.id));

  const [newSubtask, setNewSubtask] = useState("");
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<string>("indigo");

  useEffect(() => {
    setTitle(task.title);
    setPriority(task.priority);
    setDueDate(task.dueDate ?? "");
    setEstimate(task.estimateMinutes ? String(task.estimateMinutes) : "");
    setDescriptionMd(task.descriptionMd ?? "");
    setSelectedLabelIds(task.labels.map((l) => l.id));
    setAssigneeId(task.assigneeId ?? "");
  }, [task]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { data: activities = [] } = useQuery({
    queryKey: ["task-activities", task.id],
    queryFn: () => api<ActivityLog[]>(`/tasks/${task.id}/activities`),
  });

  const saveTask = useMutation({
    mutationFn: () =>
      api<Task>(`/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: title.trim() || task.title,
          version: task.version,
          descriptionMd,
          priority,
          dueDate: dueDate || null,
          clearDueDate: !dueDate,
          estimateMinutes: estimate ? Number(estimate) : null,
          clearEstimate: !estimate,
          labelIds: selectedLabelIds,
          ...(assigneeId ? { assigneeId } : { clearAssignee: true }),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      qc.invalidateQueries({ queryKey: ["task-activities", task.id] });
      announce(`Cartão ${code} atualizado.`);
      onClose();
    },
    onError: (err) => alert(err instanceof Error ? err.message : "Erro ao salvar cartão."),
  });

  const deleteTask = useMutation({
    mutationFn: () => api(`/tasks/${task.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      qc.invalidateQueries({ queryKey: ["trash-tasks", boardId] });
      announce(`Cartão ${code} movido para a lixeira.`);
      onClose();
    },
    onError: () => alert("Não foi possível excluir o cartão."),
  });

  const addSubtask = useMutation({
    mutationFn: (subTitle: string) =>
      api<Subtask>(`/tasks/${task.id}/subtasks`, {
        method: "POST",
        body: JSON.stringify({ title: subTitle }),
      }),
    onSuccess: () => {
      setNewSubtask("");
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Subtarefa adicionada.");
    },
  });

  const toggleSubtask = useMutation({
    mutationFn: (st: Subtask) =>
      api<Subtask>(`/subtasks/${st.id}`, {
        method: "PATCH",
        body: JSON.stringify({ done: !st.done }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board", boardId] }),
  });

  const removeSubtask = useMutation({
    mutationFn: (subId: string) => api(`/subtasks/${subId}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board", boardId] }),
  });

  const createLabel = useMutation({
    mutationFn: () =>
      api<{ id: string }>(`/boards/${boardId}/labels`, {
        method: "POST",
        body: JSON.stringify({ name: newLabelName.trim(), colorToken: newLabelColor }),
      }),
    onSuccess: (created) => {
      setNewLabelName("");
      setSelectedLabelIds((prev) => [...prev, created.id]);
      qc.invalidateQueries({ queryKey: ["board", boardId] });
      announce("Etiqueta criada.");
    },
  });

  const doneCount = task.subtasks.filter((s) => s.done).length;
  const totalSubs = task.subtasks.length;
  const progressPct = totalSubs === 0 ? 0 : Math.round((doneCount / totalSubs) * 100);

  function handleSave(e: FormEvent) {
    e.preventDefault();
    saveTask.mutate();
  }

  function toggleLabel(id: string) {
    setSelectedLabelIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
      <div className="modal-backdrop drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" onClick={onClose}>
        <div className="modal-panel drawer-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <span className="code">{code}</span>
              <h2 id="task-modal-title" style={{ margin: "0.15rem 0 0" }}>Detalhes do Cartão</h2>
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {canEdit && <button type="button" onClick={() => { onStartFocus(task.id); onClose(); }}>
                ⏱ Focar neste cartão
              </button>}
              <button type="button" onClick={onClose} aria-label="Fechar janela">Fechar ✕</button>
            </div>
          </div>

        {!canEdit && <p className="team-note" role="note">Você é Observador neste quadro: pode ver o cartão, mas não editar.</p>}
        <form onSubmit={handleSave}>
        <fieldset disabled={!canEdit} className="modal-grid modal-fieldset">
          <div className="modal-main">
            <label className="field">
              <span>Título do cartão</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
            </label>

            <div className="row-3">
              <label className="field">
                <span>Prioridade</span>
                <select value={priority} onChange={(e) => setPriority(e.target.value as Task["priority"])}>
                  {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Prazo de entrega</span>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </label>

              <label className="field">
                <span>Estimativa (minutos)</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={5}
                  placeholder="Ex.: 60"
                  value={estimate}
                  onChange={(e) => setEstimate(e.target.value)}
                />
              </label>
            </div>

            <div className="field">
              <label htmlFor="task-assignee">Responsável</label>
              <div className="assignee-picker">
                {assigneeId && byId.get(assigneeId) && (
                  <Avatar id={assigneeId} name={byId.get(assigneeId)!.displayName} src={byId.get(assigneeId)!.avatar} size={32} />
                )}
                <select id="task-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                  <option value="">Ninguém</option>
                  {meId && assignable.some((m) => m.userId === meId) && <option value={meId}>Eu</option>}
                  {assignable.filter((m) => m.userId !== meId).map((m) => (
                    <option key={m.userId} value={m.userId}>{m.displayName}{m.title ? ` · ${m.title}` : ""}</option>
                  ))}
                </select>
              </div>
              <p className="field-hint" style={{ margin: 0 }}>A pessoa escolhida recebe uma notificação.</p>
            </div>

            {/* Descrição em Markdown */}
            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Descrição (Markdown)</span>
                <div role="tablist" aria-label="Modo da descrição" style={{ display: "flex", gap: "0.25rem" }}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mdTab === "write"}
                    className={mdTab === "write" ? "primary" : ""}
                    onClick={() => setMdTab("write")}
                  >
                    Escrever
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mdTab === "preview"}
                    className={mdTab === "preview" ? "primary" : ""}
                    onClick={() => setMdTab("preview")}
                  >
                    Pré-visualizar
                  </button>
                </div>
              </div>

              {mdTab === "write" ? (
                <textarea
                  rows={5}
                  value={descriptionMd}
                  onChange={(e) => setDescriptionMd(e.target.value)}
                  placeholder="Use **negrito**, `código`, ### títulos, - listas ou [link](https://...)"
                />
              ) : (
                <div className="md-box">
                  <MarkdownPreview source={descriptionMd} />
                </div>
              )}
            </div>

            {/* Subtarefas com Barra de Progresso */}
            <section aria-labelledby="subtasks-heading" className="sub-section">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 id="subtasks-heading" style={{ margin: 0, fontSize: "1rem" }}>
                  Subtarefas ({doneCount}/{totalSubs})
                </h3>
                {totalSubs > 0 && <span className="code">{progressPct}% concluído</span>}
              </div>

              {totalSubs > 0 && (
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progresso das subtarefas"
                >
                  <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
              )}

              <ul className="subtask-list">
                {task.subtasks.map((st) => (
                  <li key={st.id} className="subtask-item">
                    <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", flex: 1, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={st.done}
                        onChange={() => toggleSubtask.mutate(st)}
                        style={{ width: 20, height: 20, minWidth: 20, minHeight: 20 }}
                      />
                      <span style={{ textDecoration: st.done ? "line-through" : "none", opacity: st.done ? 0.7 : 1 }}>
                        {st.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Remover subtarefa ${st.title}`}
                      onClick={() => removeSubtask.mutate(st.id)}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>

              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
                <label className="sr-only" htmlFor="new-subtask-input">Nova subtarefa</label>
                <input
                  id="new-subtask-input"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Adicionar item de checklist..."
                  style={{ flex: 1 }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (newSubtask.trim()) addSubtask.mutate(newSubtask.trim());
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => newSubtask.trim() && addSubtask.mutate(newSubtask.trim())}
                >
                  + Item
                </button>
              </div>
            </section>
          </div>

          {/* Barra lateral: Etiquetas, Tempo Focado e Histórico */}
          <aside className="modal-side">
            <div className="side-box">
              <h3 style={{ margin: "0 0 0.5rem", fontSize: "0.95rem" }}>Etiquetas</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                {snap.labels.map((lb) => {
                  const active = selectedLabelIds.includes(lb.id);
                  return (
                    <button
                      key={lb.id}
                      type="button"
                      aria-pressed={active}
                      className={`label-chip label-${lb.colorToken} ${active ? "chip-selected" : ""}`}
                      onClick={() => toggleLabel(lb.id)}
                    >
                      {active ? "✓ " : ""}{lb.name}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "grid", gap: "0.35rem", marginTop: "0.75rem", paddingTop: "0.75rem", borderTop: "1px solid var(--border-soft)" }}>
                <span className="code">Nova etiqueta no quadro</span>
                <input
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Nome da etiqueta"
                  maxLength={32}
                />
                <div style={{ display: "flex", gap: "0.35rem" }}>
                  <select value={newLabelColor} onChange={(e) => setNewLabelColor(e.target.value)} style={{ flex: 1 }}>
                    {LABEL_COLORS.map((c) => (
                      <option key={c.token} value={c.token}>{c.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => newLabelName.trim() && createLabel.mutate()}
                  >
                    Criar
                  </button>
                </div>
              </div>
            </div>

            <div className="side-box">
              <h3 style={{ margin: "0 0 0.35rem", fontSize: "0.95rem" }}>Métricas do Cartão</h3>
              <p className="code" style={{ margin: 0 }}>
                Tempo focado registrado: <strong>{task.focusedMinutes} min</strong>
              </p>
              {task.estimateMinutes && (
                <p className="code" style={{ margin: "0.25rem 0 0" }}>
                  Estimativa: <strong>{task.estimateMinutes} min</strong>
                </p>
              )}
            </div>

            <div className="side-box">
              <h3 style={{ margin: "0 0 0.35rem", fontSize: "0.95rem" }}>Histórico recente</h3>
              {activities.length === 0 ? (
                <p className="code" style={{ margin: 0 }}>Sem registros.</p>
              ) : (
                <ul className="activity-list">
                  {activities.slice(0, 6).map((a) => (
                    <li key={a.id}>
                      <strong>{translateActivity(a.type)}</strong>
                      <span className="code"> · {new Date(a.createdAt).toLocaleString("pt-BR")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ display: "grid", gap: "0.5rem", marginTop: "auto" }}>
              <button type="submit" className="primary" disabled={saveTask.isPending}>
                {saveTask.isPending ? "Salvando..." : "Salvar alterações"}
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={() => deleteTask.mutate()}
                disabled={deleteTask.isPending}
              >
                🗑 Mover para lixeira
              </button>
            </div>
          </aside>
        </fieldset>
        </form>
      </div>
    </div>
  );
}

export function translateActivity(type: string): string {
  switch (type) {
    case "CREATED": return "Cartão criado";
    case "UPDATED": return "Cartão editado";
    case "MOVED": return "Movido de coluna";
    case "DELETED": return "Enviado à lixeira";
    case "RESTORED": return "Restaurado";
    case "FOCUS_COMPLETED": return "Sessão de foco";
    default: return type;
  }
}
