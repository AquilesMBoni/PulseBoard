"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import type { Role } from "@/features/board/model";
import { canGrant, canManage, relativeTime, ROLE_HINT, ROLE_LABEL, type Member, type TeamData } from "@/features/team/model";

const ROLES: Role[] = ["ADMIN", "MEMBER", "VIEWER"];

/**
 * Equipe e acessos do quadro (estilo ClickUp): quem participa, papel e cargo de cada um, quem está online,
 * convites e controle de acesso para administradores. As regras são conferidas de novo no servidor.
 */
export function TeamPanel({ boardId, boardName, meId, team, onClose, onLeft }: {
  boardId: string; boardName: string; meId?: string; team?: TeamData; onClose: () => void; onLeft: () => void;
}) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const closeRef = useRef<HTMLButtonElement>(null);
  const myRole = team?.myRole;
  const isAdmin = myRole === "OWNER" || myRole === "ADMIN";
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [title, setTitle] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["team", boardId] });
    qc.invalidateQueries({ queryKey: ["boards"] });
  };

  const add = useMutation({
    mutationFn: () => api<{ status: "ADDED" | "INVITED" }>(`/boards/${boardId}/members`, {
      method: "POST", body: JSON.stringify({ email: email.trim(), role, title: title.trim() || null }),
    }),
    onSuccess: (r) => {
      const msg = r.status === "ADDED"
        ? `${email} foi adicionado como ${ROLE_LABEL[role]} e recebeu uma notificação.`
        : `${email} ainda não tem conta: o convite fica pendente e vale assim que a pessoa se cadastrar com este e-mail.`;
      setResult(msg);
      announce(msg);
      setEmail(""); setTitle("");
      refresh();
    },
    onError: (e) => alert(e instanceof Error ? e.message : "Não foi possível adicionar."),
  });

  const update = useMutation({
    mutationFn: (v: { userId: string; role?: Role; title?: string }) =>
      api(`/boards/${boardId}/members/${v.userId}`, { method: "PATCH", body: JSON.stringify({ role: v.role, title: v.title }) }),
    onSuccess: (_r, v) => { announce(v.role ? `Papel alterado para ${ROLE_LABEL[v.role]}.` : "Cargo atualizado."); refresh(); },
    onError: (e) => { alert(e instanceof Error ? e.message : "Não foi possível alterar."); refresh(); },
  });

  const remove = useMutation({
    mutationFn: (m: Member) => api(`/boards/${boardId}/members/${m.userId}`, { method: "DELETE" }),
    onSuccess: (_r, m) => {
      if (m.userId === meId) { announce(`Você saiu do quadro “${boardName}”.`); onLeft(); return; }
      announce(`${m.displayName} foi removido do quadro.`);
      refresh();
      qc.invalidateQueries({ queryKey: ["board", boardId] });
    },
    onError: (e) => alert(e instanceof Error ? e.message : "Não foi possível remover."),
  });

  const cancelInvite = useMutation({
    mutationFn: (id: string) => api(`/boards/${boardId}/invites/${id}`, { method: "DELETE" }),
    onSuccess: () => { announce("Convite cancelado."); refresh(); },
    onError: (e) => alert(e instanceof Error ? e.message : "Não foi possível cancelar."),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (email.trim()) add.mutate();
  }

  const members = team?.members ?? [];
  const onlineCount = members.filter((m) => m.online).length;

  return (
    <div className="modal-backdrop drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="team-title" onClick={onClose}>
      <div className="modal-panel drawer-panel team-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="team-title" style={{ margin: 0 }}>Equipe e acessos</h2>
            <p className="muted-text" style={{ margin: "2px 0 0", fontSize: 13 }}>{members.length} membros · {onlineCount} online agora</p>
          </div>
          <button type="button" ref={closeRef} onClick={onClose}>Fechar ✕</button>
        </div>

        {isAdmin ? (
          <form className="team-invite" onSubmit={submit} aria-labelledby="invite-title">
            <h3 id="invite-title">Adicionar pessoa</h3>
            <label className="field"><span>E-mail</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com" required maxLength={254} />
            </label>
            <div className="row-2">
              <label className="field"><span>Papel (acesso)</span>
                <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  {ROLES.filter((r) => canGrant(myRole, r)).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              </label>
              <label className="field"><span>Cargo</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Dev Front-end" maxLength={60} />
              </label>
            </div>
            <p className="field-hint">{ROLE_HINT[role]}.</p>
            <button type="submit" className="primary" disabled={add.isPending}>{add.isPending ? "Adicionando…" : "Adicionar à equipe"}</button>
            {result && <p className="team-invite__result">{result}</p>}
          </form>
        ) : (
          <p className="team-note">Você é <strong>{myRole ? ROLE_LABEL[myRole] : "membro"}</strong> neste quadro. Só administradores adicionam pessoas e mudam papéis.</p>
        )}

        <h3 className="team-section-title">Membros</h3>
        <ul className="team-list">
          {members.map((m) => {
            const self = m.userId === meId;
            const manageable = !self && canManage(myRole, m.role, null);
            const roleOptions = (["OWNER", ...ROLES] as Role[]).filter((r) => r === m.role || (!self && canManage(myRole, m.role, r)));
            return (
              <li key={m.userId} className="team-member">
                <Avatar id={m.userId} name={m.displayName} src={m.avatar} size={44} online={m.online} />
                <div className="team-member__info">
                  <strong>{m.displayName}{self && <span className="muted-text"> (você)</span>}</strong>
                  <span className="team-member__meta">{m.email}</span>
                  <span className="team-member__meta">
                    {m.online ? <span className="team-online">● online agora</span> : m.lastSeen ? `visto ${relativeTime(m.lastSeen)}` : "offline"}
                  </span>
                  {(isAdmin || self) ? (
                    <label className="team-member__title">
                      <span className="sr-only">Cargo de {m.displayName}</span>
                      <input key={`${m.userId}-${m.title ?? ""}`} defaultValue={m.title ?? ""} placeholder="Adicionar cargo" maxLength={60}
                        onBlur={(e) => { const v = e.target.value.trim(); if (v !== (m.title ?? "")) update.mutate({ userId: m.userId, title: v }); }} />
                    </label>
                  ) : m.title && <span className="team-member__cargo">{m.title}</span>}
                </div>
                <div className="team-member__actions">
                  {roleOptions.length > 1 ? (
                    <label>
                      <span className="sr-only">Papel de {m.displayName}</span>
                      <select value={m.role} onChange={(e) => update.mutate({ userId: m.userId, role: e.target.value as Role })}>
                        {roleOptions.map((r) => <option key={r} value={r} disabled={r === "OWNER"}>{ROLE_LABEL[r]}</option>)}
                      </select>
                    </label>
                  ) : (
                    <span className={`role-badge role-badge--${m.role.toLowerCase()}`} title={ROLE_HINT[m.role]}>{ROLE_LABEL[m.role]}</span>
                  )}
                  {manageable && (
                    <button type="button" className="danger-btn" onClick={() => { if (window.confirm(`Remover ${m.displayName} do quadro?`)) remove.mutate(m); }}>
                      Remover<span className="sr-only"> {m.displayName}</span>
                    </button>
                  )}
                  {self && m.role !== "OWNER" && (
                    <button type="button" onClick={() => { if (window.confirm(`Sair do quadro “${boardName}”? Você perde o acesso.`)) remove.mutate(m); }}>Sair do quadro</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {isAdmin && (team?.invites.length ?? 0) > 0 && (
          <>
            <h3 className="team-section-title">Convites pendentes</h3>
            <ul className="team-list">
              {team!.invites.map((i) => (
                <li key={i.id} className="team-member team-member--invite">
                  <span className="pulse-avatar" style={{ ["--size" as string]: "44px", ["--hue" as string]: 220 }} aria-hidden="true"><span className="pulse-avatar__initials">✉</span></span>
                  <div className="team-member__info">
                    <strong>{i.email}</strong>
                    <span className="team-member__meta">{ROLE_LABEL[i.role]}{i.title ? ` · ${i.title}` : ""} · enviado {relativeTime(i.createdAt)}</span>
                  </div>
                  <button type="button" onClick={() => cancelInvite.mutate(i.id)}>Cancelar<span className="sr-only"> convite de {i.email}</span></button>
                </li>
              ))}
            </ul>
          </>
        )}

        <details className="team-legend">
          <summary>O que cada papel pode fazer</summary>
          <ul>{(["OWNER", "ADMIN", "MEMBER", "VIEWER"] as Role[]).map((r) => <li key={r}><strong>{ROLE_LABEL[r]}:</strong> {ROLE_HINT[r]}.</li>)}</ul>
        </details>
      </div>
    </div>
  );
}
