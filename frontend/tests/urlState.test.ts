import { describe, expect, it } from "vitest";
import { INITIAL_FILTERS } from "@/features/board/model";
import { parseFilters, parseView, toQuery } from "@/features/board/useBoardUrlState";

describe("estado na URL", () => {
  it("valores padrão não poluem a URL", () => {
    expect(toQuery("board", INITIAL_FILTERS)).toBe("");
  });
  it("ida e volta preserva visão e filtros", () => {
    const f = { query: "login", priority: "HIGH", labelId: "l1", dueFilter: "OVERDUE" as const };
    const p = new URLSearchParams(toQuery("list", f));
    expect(parseView(p)).toBe("list");
    expect(parseFilters(p)).toEqual(f);
  });
  it("valores inválidos na URL caem no padrão", () => {
    const p = new URLSearchParams("view=xyz&due=talvez");
    expect(parseView(p)).toBe("board");
    expect(parseFilters(p).dueFilter).toBe("ALL");
  });
});
