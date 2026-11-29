"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, getToken } from "@/lib/api";
import type { AppNotification, ChatMessage, Presence, TeamData } from "./model";

export function useTeam(boardId: string, enabled = true) {
  return useQuery({ queryKey: ["team", boardId], queryFn: () => api<TeamData>(`/boards/${boardId}/members`), staleTime: 30_000, enabled, retry: false });
}

/** Batimento de presença a cada 15 s; também traz os contadores de chat e notificações não lidos. */
export function usePresence(boardId: string, enabled = true) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["presence", boardId],
    queryFn: () => api<Presence>(`/boards/${boardId}/presence`, { method: "POST" }),
    enabled,
    retry: false,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  // Ao sair do quadro (troca de rota ou aba fechada), avisa que saiu
  useEffect(() => {
    if (!enabled) return;
    const leave = () => {
      const token = getToken();
      if (!token) return;
      fetch(`/api/v1/boards/${boardId}/presence`, { method: "DELETE", keepalive: true, credentials: "include", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    };
    window.addEventListener("pagehide", leave);
    return () => { window.removeEventListener("pagehide", leave); leave(); qc.removeQueries({ queryKey: ["presence", boardId] }); };
  }, [boardId, qc, enabled]);
  return q;
}

export function useNotifications(enabled = true) {
  return useQuery({ queryKey: ["notifications"], queryFn: () => api<AppNotification[]>("/notifications"), enabled, refetchInterval: 30_000 });
}

export function useChat(boardId: string, open: boolean) {
  return useQuery({
    queryKey: ["chat", boardId],
    queryFn: () => api<ChatMessage[]>(`/boards/${boardId}/messages`),
    enabled: open,
    refetchInterval: open ? 4_000 : false,
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api("/notifications/read-all", { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["presence"] }); },
  });
}
