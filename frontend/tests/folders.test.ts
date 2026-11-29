import { describe, expect, it } from "vitest";
import type { BoardSummary } from "@/features/board/model";
import { groupBoards, type Folder } from "@/features/folders/model";

const folder = (id: string, name: string, kind: Folder["kind"], position: string): Folder =>
  ({ id, name, kind, position, colorToken: "indigo", boardCount: 0, createdAt: "2026-01-01T00:00:00Z" });
const board = (id: string, name: string, folderId: string | null, favorite = false): BoardSummary =>
  ({ id, name, key: id.toUpperCase(), nextTaskNumber: 1, favorite, folderId });

describe("agrupamento de quadros em pastas", () => {
  const folders = [folder("f2", "Clientes", "PROJECT", "n"), folder("f1", "Maracujá", "PERSONAL", "m")];

  it("põe a pasta pessoal primeiro e respeita a ordem das demais", () => {
    const g = groupBoards([...folders, folder("f3", "Arquivo", "PROJECT", "o")], []);
    expect(g.map((x) => x.name)).toEqual(["Maracujá", "Clientes", "Arquivo"]);
  });

  it("dentro da pasta, favoritos primeiro e depois ordem alfabética", () => {
    const g = groupBoards(folders, [board("b1", "Zebra", "f1"), board("b2", "Alfa", "f1"), board("b3", "Ômega", "f1", true)]);
    expect(g[0].boards.map((b) => b.name)).toEqual(["Ômega", "Alfa", "Zebra"]);
  });

  it("quadros sem pasta (ou de uma pasta excluída) caem em “Sem pasta”, por último", () => {
    const g = groupBoards(folders, [board("b1", "Solto", null), board("b2", "Órfão", "pasta-que-sumiu"), board("b3", "Guardado", "f2")]);
    expect(g.map((x) => x.name)).toEqual(["Maracujá", "Clientes", "Sem pasta"]);
    expect(g[2].id).toBeNull();
    expect(g[2].boards.map((b) => b.name)).toEqual(["Órfão", "Solto"]);
    expect(g[1].boards.map((b) => b.name)).toEqual(["Guardado"]);
  });

  it("sem quadros soltos, “Sem pasta” nem aparece", () => {
    expect(groupBoards(folders, [board("b1", "X", "f1")]).map((x) => x.name)).toEqual(["Maracujá", "Clientes"]);
    expect(groupBoards([], [])).toEqual([]);
  });
});
