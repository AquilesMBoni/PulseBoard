"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { IconSend } from "@/components/icons";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import { encodeMentions, parseMessage, relativeTime, type ChatMessage, type Member } from "@/features/team/model";
import { useChat } from "@/features/team/useTeam";

/**
 * Chat da equipe do quadro. Atualiza a cada 4 s enquanto aberto; "@" abre a lista de pessoas para mencionar
 * (a menção vira notificação para a pessoa). Mensagens são texto puro: nada de HTML vindo de outros usuários.
 */
export function TeamChat({ boardId, boardName, meId, members, isAdmin, onClose }: {
  boardId: string; boardName: string; meId?: string; members: Member[]; isAdmin: boolean; onClose: () => void;
}) {
  const qc = useQueryClient();
  const { alert } = useAnnouncer();
  const { data: messages = [], isPending, isError } = useChat(boardId, true);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<Member[]>([]);
  const [mention, setMention] = useState<{ query: string; index: number } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const byId = new Map(members.map((m) => [m.userId, m]));

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape" && !mention) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, mention]);

  // Aberto = lido: zera o contador e mantém zerado enquanto chegam mensagens
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    api(`/boards/${boardId}/messages/read`, { method: "POST" })
      .then(() => qc.invalidateQueries({ queryKey: ["presence", boardId] }))
      .catch(() => {});
    end.current?.scrollIntoView({ block: "end" });
  }, [boardId, lastId, qc]);

  const send = useMutation({
    mutationFn: (body: string) => api<ChatMessage>(`/boards/${boardId}/messages`, { method: "POST", body: JSON.stringify({ body }) }),
    onSuccess: (m) => {
      qc.setQueryData<ChatMessage[]>(["chat", boardId], (prev = []) => [...prev, m]);
      setDraft(""); setPicked([]);
    },
    onError: (e) => alert(e instanceof Error ? e.message : "Mensagem não enviada."),
  });

  const removeMsg = useMutation({
    mutationFn: (id: string) => api(`/boards/${boardId}/messages/${id}`, { method: "DELETE" }),
    onSuccess: (_r, id) => qc.setQueryData<ChatMessage[]>(["chat", boardId], (prev = []) => prev.filter((m) => m.id !== id)),
  });

  const suggestions = mention
    ? members.filter((m) => m.userId !== meId && m.displayName.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 6)
    : [];

  function onChange(v: string, caret: number) {
    setDraft(v);
    const before = v.slice(0, caret);
    const m = before.match(/(^|\s)@([^\s@]{0,30})$/);
    setMention(m ? { query: m[2], index: 0 } : null);
  }

  function choose(m: Member) {
    const el = input.current;
    const caret = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret).replace(/@([^\s@]{0,30})$/, `@${m.displayName} `);
    const next = before + draft.slice(caret);
    setDraft(next);
    setPicked((p) => (p.some((x) => x.userId === m.userId) ? p : [...p, m]));
    setMention(null);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(before.length, before.length); });
  }

  function submit() {
    const text = draft.trim();
    if (!text || send.isPending) return;
    send.mutate(encodeMentions(text, picked));
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (mention && suggestions.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMention({ ...mention, index: (mention.index + 1) % suggestions.length }); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMention({ ...mention, index: (mention.index - 1 + suggestions.length) % suggestions.length }); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(suggestions[mention.index]); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setMention(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  }

  let lastDay = "";
  return (
    <div className="modal-backdrop drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="chat-title" onClick={onClose}>
      <div className="modal-panel drawer-panel team-chat" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="chat-title" style={{ margin: 0 }}>Chat da equipe</h2>
            <p className="muted-text" style={{ margin: "2px 0 0", fontSize: 13 }}>
              {boardName} · {members.filter((m) => m.online).length} online
            </p>
          </div>
          <button type="button" onClick={onClose}>Fechar ✕</button>
        </div>

        <div className="team-chat__log" role="log" aria-live="polite" aria-relevant="additions" aria-label="Mensagens da equipe">
          {isPending && <p className="muted-text">Carregando mensagens…</p>}
          {isError && <p role="alert">Não foi possível carregar o chat.</p>}
          {!isPending && messages.length === 0 && <p className="pulse-empty">Nenhuma mensagem ainda. Diga oi para a equipe 👋</p>}
          {messages.map((m) => {
            const author = byId.get(m.authorId);
            const mine = m.authorId === meId;
            const day = new Date(m.createdAt).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });
            const showDay = day !== lastDay;
            lastDay = day;
            return (
              <Fragment key={m.id}>
                {showDay && <div className="team-chat__day" aria-hidden="true">{day}</div>}
                <div className={`team-chat__msg ${mine ? "is-mine" : ""}`}>
                  {!mine && <Avatar id={m.authorId} name={author?.displayName ?? "Ex-membro"} src={author?.avatar} size={34} />}
                  <div className="team-chat__bubble">
                    <div className="team-chat__meta">
                      <strong>{mine ? "Você" : author?.displayName ?? "Ex-membro"}</strong>
                      {author?.title && !mine && <span>{author.title}</span>}
                      <time dateTime={m.createdAt}>{relativeTime(m.createdAt)}</time>
                    </div>
                    <p>
                      {parseMessage(m.body).map((part, i) =>
                        part.kind === "text" ? <Fragment key={i}>{part.text}</Fragment>
                          : <span key={i} className={`mention ${part.userId === meId ? "mention--me" : ""}`}>@{part.name}</span>)}
                    </p>
                    {(mine || isAdmin) && (
                      <button type="button" className="team-chat__delete" onClick={() => removeMsg.mutate(m.id)}>
                        Apagar<span className="sr-only"> mensagem de {mine ? "você" : author?.displayName}</span>
                      </button>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
          <div ref={end} />
        </div>

        <div className="team-chat__composer">
          {mention && suggestions.length > 0 && (
            <ul className="team-chat__mentions" role="listbox" id="mention-list" aria-label="Mencionar pessoa">
              {suggestions.map((m, i) => (
                <li key={m.userId} role="option" id={`mention-${m.userId}`} aria-selected={i === mention.index}
                  className={i === mention.index ? "is-active" : ""} onMouseDown={(e) => { e.preventDefault(); choose(m); }}>
                  <Avatar id={m.userId} name={m.displayName} src={m.avatar} size={26} online={m.online} />
                  <span>{m.displayName}</span>
                  {m.title && <span className="muted-text">{m.title}</span>}
                </li>
              ))}
            </ul>
          )}
          <label className="sr-only" htmlFor="team-chat-input">Mensagem para a equipe</label>
          <textarea
            id="team-chat-input"
            ref={input}
            rows={2}
            value={draft}
            maxLength={2000}
            placeholder="Escreva para a equipe… use @ para mencionar"
            role="combobox"
            aria-expanded={!!(mention && suggestions.length)}
            aria-controls="mention-list"
            aria-autocomplete="list"
            aria-activedescendant={mention && suggestions[mention.index] ? `mention-${suggestions[mention.index].userId}` : undefined}
            onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
            onKeyDown={onKeyDown}
          />
          <button type="button" className="primary" aria-label="Enviar mensagem" disabled={!draft.trim() || send.isPending} onClick={submit}>
            <IconSend width={18} height={18} />
          </button>
        </div>
        <p className="field-hint" style={{ margin: "6px 4px 0" }}>Enter envia · Shift+Enter quebra a linha · @ menciona</p>
      </div>
    </div>
  );
}
