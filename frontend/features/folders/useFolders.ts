"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Folder } from "./model";

export function useFolders(enabled = true) {
  return useQuery({ queryKey: ["folders"], queryFn: () => api<Folder[]>("/folders"), enabled, staleTime: 60_000, retry: false });
}

/** Invalida pastas e quadros juntos: a contagem de cada pasta depende dos dois. */
export function useFolderMutations() {
  const qc = useQueryClient();
  const done = () => {
    qc.invalidateQueries({ queryKey: ["folders"] });
    qc.invalidateQueries({ queryKey: ["boards"] });
  };
  return {
    create: useMutation({ mutationFn: (v: { name: string; colorToken?: string }) => api<Folder>("/folders", { method: "POST", body: JSON.stringify(v) }), onSuccess: done }),
    update: useMutation({ mutationFn: (v: { id: string; name?: string; colorToken?: string }) => api<Folder>(`/folders/${v.id}`, { method: "PATCH", body: JSON.stringify({ name: v.name, colorToken: v.colorToken }) }), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: string) => api(`/folders/${id}`, { method: "DELETE" }), onSuccess: done }),
    moveBoard: useMutation({
      mutationFn: (v: { boardId: string; folderId: string | null }) =>
        api(`/boards/${v.boardId}`, { method: "PATCH", body: JSON.stringify(v.folderId ? { folderId: v.folderId } : { clearFolder: true }) }),
      onSuccess: done,
    }),
  };
}
