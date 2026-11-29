"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import type { Snapshot, Task } from "./model";

type Vars = {
  id: string;
  columnId: string;
  title: string;
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate?: string | null;
  estimateMinutes?: number | null;
  descriptionMd?: string;
  labelIds?: string[];
};

export function useCreateTask(boardId: string) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const key = ["board", boardId];

  return useMutation({
    mutationFn: (v: Vars) => api<Task>(`/boards/${boardId}/tasks`, { method: "POST", body: JSON.stringify(v) }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Snapshot>(key)!;
      const optimisticTask: Task = {
        id: v.id,
        boardId,
        columnId: v.columnId,
        number: 0,
        title: v.title,
        descriptionMd: v.descriptionMd ?? "",
        priority: v.priority ?? "MEDIUM",
        dueDate: v.dueDate ?? null,
        estimateMinutes: v.estimateMinutes ?? null,
        position: "~",
        startedAt: null,
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: 0,
        labels: previous.labels.filter((l) => v.labelIds?.includes(l.id)),
        subtasks: [],
        focusedMinutes: 0,
      };
      qc.setQueryData<Snapshot>(key, { ...previous, tasks: [...previous.tasks, optimisticTask] });
      announce(`Cartão "${v.title}" adicionado.`);
      return { previous };
    },
    onError: (_e, v, ctx) => {
      if (ctx) qc.setQueryData(key, ctx.previous);
      alert(`Não foi possível criar o cartão "${v.title}". Tente novamente.`);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
