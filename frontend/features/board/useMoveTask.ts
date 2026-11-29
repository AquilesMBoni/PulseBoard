"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import { applyMove, taskCode, tasksOf, type MoveVars, type Snapshot } from "./model";
import { markCompleted } from "./recent";

export function useMoveTask(boardId: string) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const key = ["board", boardId];

  return useMutation({
    mutationFn: (v: MoveVars) =>
      api<{ id: string; version: number }>(`/tasks/${v.taskId}/move`, {
        method: "POST",
        // versão que o usuário viu: se outro lugar alterou o cartão, o servidor responde 409
        body: JSON.stringify({ columnId: v.toColumnId, afterId: v.afterId, beforeId: v.beforeId, version: qc.getQueryData<Snapshot>(key)?.tasks.find((t) => t.id === v.taskId)?.version }),
      }),
    scope: { id: "board-moves" },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Snapshot>(key)!;
      const next = applyMove(previous, v);
      if (next.columns.find((c) => c.id === v.toColumnId)?.category === "DONE") markCompleted(v.taskId);
      qc.setQueryData(key, next);
      const task = next.tasks.find((t) => t.id === v.taskId)!;
      const col = next.columns.find((c) => c.id === v.toColumnId)!;
      const list = tasksOf(next.tasks, col.id);
      announce(`${taskCode(next, task)} movido para ${col.name}, posição ${list.findIndex((t) => t.id === task.id) + 1} de ${list.length}.`);
      return { previous };
    },
    // Atualiza a versão já no cache para o próximo movimento enfileirado não gerar 409 falso.
    onSuccess: (res) =>
      qc.setQueryData<Snapshot>(key, (s) => (s ? { ...s, tasks: s.tasks.map((t) => (t.id === res.id ? { ...t, version: res.version } : t)) } : s)),
    onError: (e, v, ctx) => {
      if (!ctx) return;
      qc.setQueryData(key, ctx.previous);
      const t = ctx.previous.tasks.find((x) => x.id === v.taskId)!;
      const conflict = e instanceof ApiError && e.status === 409;
      alert(conflict ? `${taskCode(ctx.previous, ctx.previous.tasks.find((x) => x.id === v.taskId)!)} foi alterado em outro lugar. O quadro foi recarregado.` : `Não foi possível mover ${taskCode(ctx.previous, t)}. O cartão voltou para ${ctx.previous.columns.find((c) => c.id === t.columnId)?.name}.`);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-task-id="${v.taskId}"] button`)?.focus());
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
