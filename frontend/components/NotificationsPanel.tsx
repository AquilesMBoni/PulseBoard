"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Avatar } from "@/components/Avatar";
import { api } from "@/lib/api";
import { relativeTime, type AppNotification } from "@/features/team/model";
import { useMarkAllRead, useNotifications } from "@/features/team/useTeam";

const ICON: Record<string, string> = {
  MENTION: "@", TASK_ASSIGNED: "➜", TASK_DONE: "✓", MEMBER_ADDED: "+", ROLE_CHANGED: "⇅", MEMBER_REMOVED: "−", INVITE_ACCEPTED: "✉",
};

/** Central de notificações (popover). Só traz as notificações da própria pessoa. */
export function NotificationsPanel({ onClose, onOpen }: { onClose: () => void; onOpen: (n: AppNotification) => void }) {
  const qc = useQueryClient();
  const { data = [], isPending } = useNotifications(true);
  const markAll = useMarkAllRead();
  const panel = useRef<HTMLDivElement>(null);
  const unread = data.filter((n) => !n.read).length;

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const onDown = (e: MouseEvent) => { if (!panel.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(".pulse-bell")) onClose(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [onClose]);

  const read = useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["presence"] }); },
  });

  return (
    <div className="pulse-notifs" ref={panel} tabIndex={-1} role="dialog" aria-modal="false" aria-labelledby="notifs-title">
      <div className="pulse-notifs__head">
        <h2 id="notifs-title">Notificações</h2>
        <button type="button" className="pulse-link-btn" disabled={!unread || markAll.isPending} onClick={() => markAll.mutate()}>Marcar todas como lidas</button>
      </div>
      {isPending ? <p className="muted-text" style={{ padding: 12 }}>Carregando…</p> : data.length === 0 ? (
        <p className="pulse-empty">Tudo em dia. Você será avisado quando alguém te mencionar, atribuir um cartão ou mudar seu acesso.</p>
      ) : (
        <ul className="pulse-notifs__list">
          {data.map((n) => (
            <li key={n.id}>
              <button type="button" className={`pulse-notif ${n.read ? "" : "is-unread"}`} onClick={() => { if (!n.read) read.mutate(n.id); onOpen(n); }}>
                <span className="pulse-notif__avatar">
                  {n.actorId ? <Avatar id={n.actorId} name={n.actorName ?? "?"} src={n.actorAvatar} size={36} /> : <span className="pulse-avatar" style={{ ["--size" as string]: "36px", ["--hue" as string]: 262 }} aria-hidden="true" />}
                  <span className="pulse-notif__type" aria-hidden="true">{ICON[n.type] ?? "•"}</span>
                </span>
                <span className="pulse-notif__body">
                  <span>{n.text}</span>
                  <time dateTime={n.createdAt}>{relativeTime(n.createdAt)}</time>
                </span>
                {!n.read && <span className="pulse-notif__dot"><span className="sr-only">não lida</span></span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
