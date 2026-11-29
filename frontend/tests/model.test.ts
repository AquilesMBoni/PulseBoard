import { describe, expect, it } from "vitest";
import { applyMove, taskCode, tasksOf } from "@/features/board/model";
import { snapshot, task } from "./fixtures";

const ids = (s: ReturnType<typeof snapshot>, columnId: string) => tasksOf(s.tasks, columnId).map((t) => t.id);

describe("applyMove (ordem otimista)", () => {
  it("sem vizinhos, vai para o fim da coluna de destino", () => {
    expect(ids(applyMove(snapshot(), { taskId: "t1", toColumnId: "c2", afterId: null, beforeId: null }), "c2")).toEqual(["t3", "t1"]);
  });
  it("respeita afterId e beforeId", () => {
    expect(ids(applyMove(snapshot(), { taskId: "t1", toColumnId: "c2", afterId: "t3", beforeId: null }), "c2")).toEqual(["t3", "t1"]);
    expect(ids(applyMove(snapshot(), { taskId: "t1", toColumnId: "c2", afterId: null, beforeId: "t3" }), "c2")).toEqual(["t1", "t3"]);
  });
  it("reordena dentro da mesma coluna", () => {
    expect(ids(applyMove(snapshot(), { taskId: "t1", toColumnId: "c1", afterId: "t2", beforeId: null }), "c1")).toEqual(["t2", "t1"]);
  });
  it("mantém a version do cartão (só o servidor a altera)", () => {
    const s = snapshot(); s.tasks[0] = task("t1", "c1", 1, 7);
    expect(applyMove(s, { taskId: "t1", toColumnId: "c2", afterId: null, beforeId: null }).tasks.find((t) => t.id === "t1")?.version).toBe(7);
  });
  it("id desconhecido não altera o quadro", () => {
    const s = snapshot();
    expect(applyMove(s, { taskId: "nao-existe", toColumnId: "c2", afterId: null, beforeId: null })).toBe(s);
  });
  it("não muta o snapshot original (necessário para o rollback)", () => {
    const s = snapshot(); const before = JSON.stringify(s);
    applyMove(s, { taskId: "t1", toColumnId: "c2", afterId: null, beforeId: null });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe("taskCode", () => {
  it("monta KEY-n e mostra Novo para cartão ainda sem número", () => {
    const s = snapshot();
    expect(taskCode(s, s.tasks[0])).toBe("PB-1");
    expect(taskCode(s, task("x", "c1", 0))).toBe("Novo");
  });
});
