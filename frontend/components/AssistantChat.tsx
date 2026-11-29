"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { reply as localReply, STARTER_SUGGESTIONS, type AssistantAction } from "@/features/assistant/engine";
import type { Snapshot } from "@/features/board/model";
import { useTeamCtx } from "@/features/team/TeamContext";

type Msg = { id: number; role: "user" | "assistant"; text: string; actions?: AssistantAction[]; suggestions?: string[]; source?: "local" | "ia" };
type Status = { llmEnabled: boolean; provider: string };

let nextId = 1;

/**
 * Chatbot "Assistente Pulse": painel flutuante, não modal (o quadro continua utilizável ao lado).
 * Responde com o motor local; se o servidor tiver um LLM configurado, usa-o e mantém as ações locais.
 * Acessibilidade: histórico em role="log" (anunciado com educação), Esc fecha e devolve o foco ao botão.
 */
export function AssistantChat({
  snap, open, onOpenChange, pendingQuestion, onPendingConsumed, onAction,
}: {
  snap: Snapshot;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pendingQuestion: string | null;
  onPendingConsumed: () => void;
  onAction: (a: AssistantAction) => void;
}) {
  const titleId = useId();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const fab = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const { meId, members } = useTeamCtx();
  const teamRef = useRef({ meId, members: members.map((m) => ({ userId: m.userId, displayName: m.displayName, title: m.title, online: m.online, roleLabel: m.roleLabel })) });
  teamRef.current = { meId, members: members.map((m) => ({ userId: m.userId, displayName: m.displayName, title: m.title, online: m.online, roleLabel: m.roleLabel })) };

  const { data: status } = useQuery({
    queryKey: ["assistant-status"],
    queryFn: () => api<Status>("/assistant/status"),
    staleTime: Infinity,
    retry: false,
  });
  const useLlm = !!status?.llmEnabled;

  // Conversa nova ao trocar de quadro
  useEffect(() => { setMessages([]); }, [snap.board.id]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  useEffect(() => { logEnd.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  // Pergunta vinda da paleta de comandos ("Perguntar ao assistente: …")
  useEffect(() => {
    if (open && pendingQuestion) {
      onPendingConsumed();
      void ask(pendingQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pendingQuestion]);

  function close() {
    onOpenChange(false);
    requestAnimationFrame(() => fab.current?.focus());
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { id: nextId++, role: "user", text: q }]);
    setDraft("");
    const local = localReply(snapRef.current, q, undefined, teamRef.current);
    if (!useLlm) {
      setMessages((prev) => [...prev, { id: nextId++, role: "assistant", text: local.text, actions: local.actions, suggestions: local.suggestions, source: "local" }]);
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ reply: string }>("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ boardId: snapRef.current.board.id, message: q, history }),
      });
      const actions = local.intent === "fallback" ? [] : local.actions; // as ações continuam vindo do motor local (seguras e previsíveis)
      setMessages((prev) => [...prev, { id: nextId++, role: "assistant", text: r.reply, actions, source: "ia" }]);
    } catch {
      setMessages((prev) => [...prev, { id: nextId++, role: "assistant", text: `${local.text}\n\n(Respondido pelo modo local: a IA externa não respondeu agora.)`, actions: local.actions, suggestions: local.suggestions, source: "local" }]);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(draft);
  }

  function runAction(a: AssistantAction) {
    onAction(a);
    if (a.type === "openTask" || (a.type === "command" && a.command !== "palette")) onOpenChange(false);
  }

  const last = messages[messages.length - 1];
  const suggestions = messages.length === 0 ? STARTER_SUGGESTIONS : last?.role === "assistant" ? last.suggestions ?? [] : [];

  return (
    <>
      {open && (
        <section
          id="pulse-chat-panel"
          className="pulse-chat__panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
        >
          <header className="pulse-chat__head">
            <span className="pulse-chat__avatar" aria-hidden="true">✦</span>
            <div className="pulse-chat__title">
              <h2 id={titleId}>Assistente Pulse</h2>
              <span className="pulse-chat__mode">{useLlm ? "IA conectada" : "Modo local · seus dados não saem do navegador"}</span>
            </div>
            {messages.length > 0 && (
              <button type="button" className="pulse-chat__icon" onClick={() => setMessages([])} title="Limpar conversa">
                <span aria-hidden="true">↺</span><span className="sr-only">Limpar conversa</span>
              </button>
            )}
            <button type="button" className="pulse-chat__icon" onClick={close}>
              <span aria-hidden="true">✕</span><span className="sr-only">Fechar assistente</span>
            </button>
          </header>

          <div className="pulse-chat__log" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa com o assistente">
            {messages.length === 0 && (
              <div className="pulse-chat__msg pulse-chat__msg--assistant">
                <p>Oi! Pergunte sobre o quadro “{snap.board.name}” ou sobre como usar o PulseBoard. Eu também crio cartões e inicio Pomodoros.</p>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`pulse-chat__msg pulse-chat__msg--${m.role}`}>
                <span className="sr-only">{m.role === "user" ? "Você disse:" : "Assistente:"}</span>
                <p>{m.text}</p>
                {m.actions && m.actions.length > 0 && (
                  <div className="pulse-chat__actions">
                    {m.actions.map((a, i) => (
                      <button key={i} type="button" className={a.type === "createTask" || a.type === "startFocus" ? "primary" : ""} onClick={() => runAction(a)}>
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="pulse-chat__msg pulse-chat__msg--assistant pulse-chat__typing"><span /><span /><span /><span className="sr-only">Assistente digitando…</span></div>}
            <div ref={logEnd} />
          </div>

          {suggestions.length > 0 && (
            <div className="pulse-chat__suggestions" aria-label="Sugestões de perguntas" role="group">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => void ask(s)} disabled={busy}>{s}</button>
              ))}
            </div>
          )}

          <form className="pulse-chat__form" onSubmit={submit}>
            <label className="sr-only" htmlFor="pulse-chat-input">Sua pergunta</label>
            <input
              id="pulse-chat-input"
              ref={input}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Pergunte algo… ex.: o que está atrasado?"
              maxLength={1000}
              autoComplete="off"
            />
            <button type="submit" className="primary" disabled={busy || !draft.trim()} aria-label="Enviar pergunta">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </form>
        </section>
      )}
      <button
        ref={fab}
        type="button"
        className="pulse-chat__fab"
        aria-expanded={open}
        aria-controls="pulse-chat-panel"
        onClick={() => (open ? close() : onOpenChange(true))}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
          <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" strokeWidth="3" />
        </svg>
        <span className="pulse-chat__fab-text">Assistente</span>
      </button>

    </>
  );
}
