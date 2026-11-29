import { describe, expect, it } from "vitest";
import { computeColumnDrop, computeTaskDrop } from "@/features/board/dnd";
import { snapshot } from "./fixtures";

const { tasks, columns } = snapshot(); // c1: t1, t2 | c2: t3

describe("computeTaskDrop", () => {
  it("soltar sobre uma coluna manda para o fim dela", () => {
    expect(computeTaskDrop(tasks, "t1", "c2", "column")).toEqual({ toColumnId: "c2", afterId: "t3", beforeId: null });
  });
  it("soltar sobre cartão de outra coluna entra antes dele", () => {
    expect(computeTaskDrop(tasks, "t1", "t3", "task")).toEqual({ toColumnId: "c2", afterId: null, beforeId: "t3" });
  });
  it("na mesma coluna, descer entra depois do alvo", () => {
    expect(computeTaskDrop(tasks, "t1", "t2", "task")).toEqual({ toColumnId: "c1", afterId: "t2", beforeId: null });
  });
  it("na mesma coluna, subir entra antes do alvo", () => {
    expect(computeTaskDrop(tasks, "t2", "t1", "task")).toEqual({ toColumnId: "c1", afterId: null, beforeId: "t1" });
  });
  it("ids desconhecidos retornam null", () => {
    expect(computeTaskDrop(tasks, "x", "t1", "task")).toBeNull();
    expect(computeTaskDrop(tasks, "t1", "x", "task")).toBeNull();
  });
});

describe("computeColumnDrop", () => {
  it("calcula os vizinhos após reordenar", () => {
    expect(computeColumnDrop(columns, "c1", "c2")).toEqual({ afterId: "c2", beforeId: null });
    expect(computeColumnDrop(columns, "c2", "c1")).toEqual({ afterId: null, beforeId: "c1" });
  });
  it("sem mudança ou id inválido retorna null", () => {
    expect(computeColumnDrop(columns, "c1", "c1")).toBeNull();
    expect(computeColumnDrop(columns, "c1", "zz")).toBeNull();
  });
});
