import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { reply } from "@/features/assistant/engine";
import { INITIAL_FILTERS } from "@/features/board/model";
import { parseFilters, toQuery } from "@/features/board/useBoardUrlState";
import { loadRecent, pushRecent } from "@/features/commands/search";
import { canGrant, canManage, encodeMentions, initials, parseMessage, relativeTime, type Member } from "@/features/team/model";
import { resetClientState } from "@/lib/session";
import { snapshot, task } from "./fixtures";

const ana: Member = { userId: "22222222-2222-4222-8222-222222222222", displayName: "Ana Souza", email: "a@x", avatar: null, role: "ADMIN", roleLabel: "Administrador", title: "Designer", joinedAt: "", online: true, lastSeen: null };

describe("equipe: menções, papéis e utilidades", () => {
  it("menções viram token com id e voltam como partes de texto (sem HTML)", () => {
    const body = encodeMentions("Oi @Ana Souza, olha o <b>APP-4</b>", [ana]);
    expect(body).toBe(`Oi @[Ana Souza](${ana.userId}), olha o <b>APP-4</b>`);
    const parts = parseMessage(body);
    expect(parts).toEqual([
      { kind: "text", text: "Oi " },
      { kind: "mention", name: "Ana Souza", userId: ana.userId },
      { kind: "text", text: ", olha o <b>APP-4</b>" },
    ]);
  });

  it("as regras de papel espelham o servidor", () => {
    expect(canGrant("ADMIN", "ADMIN")).toBe(false);
    expect(canGrant("OWNER", "ADMIN")).toBe(true);
    expect(canManage("ADMIN", "ADMIN", null)).toBe(false);
    expect(canManage("ADMIN", "VIEWER", "MEMBER")).toBe(true);
    expect(canManage("OWNER", "OWNER", null)).toBe(false);
    expect(canManage("MEMBER", "VIEWER", null)).toBe(false);
  });

  it("iniciais e tempo relativo", () => {
    expect(initials("ana maria souza")).toBe("AS");
    expect(initials("Maracujá")).toBe("M");
    const now = Date.parse("2026-03-10T12:00:00Z");
    expect(relativeTime("2026-03-10T11:59:40Z", now)).toBe("agora");
    expect(relativeTime("2026-03-10T11:15:00Z", now)).toBe("há 45 min");
    expect(relativeTime("2026-03-09T09:00:00Z", now)).toBe("ontem");
  });

  it("filtro de responsável vai e volta pela URL", () => {
    const f = { ...INITIAL_FILTERS, assignee: "NONE" };
    expect(parseFilters(new URLSearchParams(toQuery("board", f)))).toEqual(f);
  });

  it("o assistente responde sobre os meus cartões e a equipe", () => {
    const s = snapshot();
    s.tasks = [{ ...task("t1", "c1", 1), assigneeId: "me" }, { ...task("t2", "c1", 2), assigneeId: ana.userId }];
    const team = { meId: "me", members: [{ userId: "me", displayName: "Maracujá", title: null, online: true }, { userId: ana.userId, displayName: "Ana Souza", title: "Designer", online: false }] };
    expect(reply(s, "quais são meus cartões?", undefined, team).text).toContain("PB-1");
    expect(reply(s, "quem está online agora?", undefined, team).text).toContain("1 online");
    const r = reply(s, "cartões da Ana", undefined, team);
    expect(r.text).toContain("PB-2");
    expect(r.actions).toContainEqual(expect.objectContaining({ filters: { assignee: ana.userId } }));
  });
});

describe("isolamento entre contas no mesmo navegador", () => {
  it("logout/login limpa o cache (antes a conta nova via o nome e os quadros da anterior)", () => {
    const qc = new QueryClient();
    qc.setQueryData(["me"], { displayName: "Maracujá" });
    qc.setQueryData(["boards"], [{ id: "b-de-outra-pessoa" }]);
    resetClientState(qc);
    expect(qc.getQueryData(["me"])).toBeUndefined();
    expect(qc.getQueryData(["boards"])).toBeUndefined();
  });

  it("comandos recentes são guardados por usuário", () => {
    pushRecent("b-go-123", "user-a");
    expect(loadRecent("user-a")).toEqual(["b-go-123"]);
    expect(loadRecent("user-b")).toEqual([]);
  });
});
