import { describe, expect, it } from "vitest";
import { rankNext, reply } from "@/features/assistant/engine";
import type { Snapshot, Task } from "@/features/board/model";
import { col, task } from "./fixtures";

const TODAY = "2026-03-10";
const t = (id: string, columnId: string, n: number, extra: Partial<Task> = {}): Task => ({ ...task(id, columnId, n), ...extra });

function board(): Snapshot {
  return {
    board: { id: "b1", name: "Lançamento", key: "APP", nextTaskNumber: 7, favorite: false },
    columns: [col("c1", "Backlog"), { ...col("c2", "Em andamento", "DOING"), wipLimit: 1 }, col("c3", "Concluído", "DONE")],
    labels: [{ id: "l1", boardId: "b1", name: "Bug", colorToken: "rose" }],
    activeFocus: null,
    tasks: [
      t("t1", "c1", 1, { title: "Revisão de acessibilidade", dueDate: "2026-03-08", priority: "MEDIUM" }),
      t("t2", "c1", 2, { title: "Configurar refresh token", dueDate: TODAY, priority: "HIGH" }),
      t("t3", "c2", 3, { title: "Corrigir sessão expirada", priority: "URGENT", labels: [{ id: "l1", boardId: "b1", name: "Bug", colorToken: "rose" }],
        subtasks: [{ id: "s1", taskId: "t3", title: "a", done: true, position: 0 }, { id: "s2", taskId: "t3", title: "b", done: false, position: 1 }] }),
      t("t4", "c2", 4, { title: "Checkout expresso", dueDate: "2026-03-14", priority: "LOW" }),
      t("t5", "c3", 5, { title: "Notas da versão", dueDate: "2026-03-01", completedAt: "2026-03-02T10:00:00Z" }),
      t("t6", "c1", 6, { title: "Telemetria", priority: "LOW" }),
    ],
  };
}

describe("Assistente Pulse (motor local)", () => {
  const snap = board();

  it("lista atrasados sem contar concluídos e oferece o filtro", () => {
    const r = reply(snap, "O que está atrasado?", TODAY);
    expect(r.intent).toBe("overdue");
    expect(r.text).toContain("APP-1");
    expect(r.text).not.toContain("APP-5");
    expect(r.actions).toContainEqual(expect.objectContaining({ type: "setFilters", filters: { dueFilter: "OVERDUE" } }));
  });

  it("entende perguntas sem acento e com acento do mesmo jeito", () => {
    expect(reply(snap, "o que vence hoje", TODAY).text).toContain("APP-2");
    expect(reply(snap, "O que vence HOJE?", TODAY).text).toContain("APP-2");
    expect(reply(snap, "cartões em revisao", TODAY).intent).not.toBe("fallback");
  });

  it("sugere a próxima tarefa priorizando atraso, prazo e prioridade", () => {
    const ranked = rankNext(snap, TODAY).map((r) => r.task.id);
    expect(ranked[0]).toBe("t1"); // atrasado
    expect(ranked).not.toContain("t5"); // concluído não entra
    const r = reply(snap, "o que devo fazer agora?", TODAY);
    expect(r.intent).toBe("next");
    expect(r.actions[0]).toMatchObject({ type: "startFocus", taskId: "t1" });
  });

  it("detalha um cartão pelo código", () => {
    const r = reply(snap, "me fala do app-3", TODAY);
    expect(r.intent).toBe("task");
    expect(r.text).toContain("Subtarefas: 1/2");
    expect(r.text).toContain("Bug");
    expect(reply(snap, "APP-99", TODAY).text).toContain("Não encontrei");
  });

  it("prepara a criação de cartão com coluna opcional, sem criar sozinho", () => {
    const r = reply(snap, "criar cartão Revisar contrato na coluna Em andamento", TODAY);
    expect(r.intent).toBe("create");
    expect(r.actions[0]).toMatchObject({ type: "createTask", title: "Revisar contrato", columnId: "c2" });
    const d = reply(snap, "nova tarefa: Planejar sprint", TODAY);
    expect(d.actions[0]).toMatchObject({ type: "createTask", title: "Planejar sprint", columnId: "c1" });
    expect(reply(snap, "criar cartão", TODAY).actions).toHaveLength(0);
  });

  it("avisa sobre limite WIP e não confunde status com tutorial", () => {
    const r = reply(snap, "Como estão os limites WIP?", TODAY);
    expect(r.intent).toBe("wip");
    expect(r.text).toContain("Em andamento");
    expect(r.text).toMatch(/passou do limite/);
  });

  it("responde guias de uso", () => {
    expect(reply(snap, "Como exportar um backup?", TODAY).intent).toBe("guide");
    expect(reply(snap, "como funciona a segurança das senhas?", TODAY).text).toContain("Argon2id");
    expect(reply(snap, "onde fica o timer de foco", TODAY).text).toContain("Pomodoro");
  });

  it("resume o quadro, filtra por etiqueta e busca por palavras", () => {
    const s = reply(snap, "resumo do quadro", TODAY);
    expect(s.intent).toBe("summary");
    expect(s.text).toContain("17%"); // 1 de 6 concluído
    expect(s.text).toContain("Limite WIP excedido em: Em andamento");
    expect(reply(snap, "cartões com a etiqueta bug", TODAY).actions).toContainEqual(expect.objectContaining({ filters: { labelId: "l1" } }));
    expect(reply(snap, "procurar telemetria", TODAY).text).toContain("APP-6");
  });

  it("cumprimenta, agradece e tem uma saída para o que não entende", () => {
    expect(reply(snap, "Oi!", TODAY).suggestions?.length).toBeGreaterThan(0);
    expect(reply(snap, "valeu", TODAY).intent).toBe("thanks");
    expect(reply(snap, "xyzzy plugh", TODAY).intent).toBe("fallback");
  });
});
