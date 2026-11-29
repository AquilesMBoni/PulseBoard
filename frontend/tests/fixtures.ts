import type { Column, Snapshot, Task } from "@/features/board/model";
export const col = (id: string, name: string, category: Column["category"] = "TODO"): Column =>
  ({ id, boardId: "b1", name, position: id, category, wipLimit: null, version: 0 });
export const task = (id: string, columnId: string, number: number, version = 0): Task => ({
  id, boardId: "b1", columnId, number, title: `Tarefa ${number}`, descriptionMd: "", priority: "MEDIUM", dueDate: null,
  estimateMinutes: null, position: id, startedAt: null, completedAt: null, createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z", version, labels: [], subtasks: [], focusedMinutes: 0,
});
export const snapshot = (): Snapshot => ({
  board: { id: "b1", name: "Teste", key: "PB", nextTaskNumber: 4, favorite: false },
  columns: [col("c1", "A fazer"), col("c2", "Em andamento", "DOING")],
  tasks: [task("t1", "c1", 1), task("t2", "c1", 2), task("t3", "c2", 3)],
  labels: [], activeFocus: null,
});
