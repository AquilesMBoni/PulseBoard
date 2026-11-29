import { describe, expect, it } from "vitest";
import { rankCommands, scoreCommand, type Command } from "@/features/commands/search";
import { passwordProblem, passwordStrength } from "@/lib/password";
import { fold } from "@/lib/text";

const cmd = (id: string, label: string, group = "Geral", keywords = ""): Command => ({ id, label, group, keywords, action: () => {} });

describe("busca da paleta de comandos", () => {
  const list = [
    cmd("v-cal", "Ir para Calendário", "Navegação", "agenda prazos"),
    cmd("t-dark", "Tema escuro", "Aparência", "dark noturno"),
    cmd("f-over", "Mostrar cartões atrasados", "Filtros", "vencidos"),
    cmd("v-list", "Ir para Lista", "Navegação", "tabela"),
  ];

  it("ignora acentos e caixa", () => {
    expect(fold("Calendário ÇÃO")).toBe("calendario cao");
    expect(rankCommands(list, "calendario").map((c) => c.id)).toEqual(["v-cal"]);
    expect(rankCommands(list, "CALEND").map((c) => c.id)).toEqual(["v-cal"]);
  });

  it("aceita sinônimos e várias palavras em qualquer ordem", () => {
    expect(rankCommands(list, "dark")[0].id).toBe("t-dark");
    expect(rankCommands(list, "atrasados mostrar")[0].id).toBe("f-over");
    expect(scoreCommand(list[0], "tema")).toBe(-1);
  });

  it("prefere acerto no começo do rótulo e mantém a ordem nos empates", () => {
    const r = rankCommands([cmd("a", "Abrir lixeira"), cmd("b", "Lixeira: esvaziar")], "lixeira");
    expect(r[0].id).toBe("b");
    expect(rankCommands(list, "").map((c) => c.id)).toEqual(list.map((c) => c.id));
  });
});

describe("força de senha (espelho da regra do servidor)", () => {
  it("recusa senhas curtas, comuns ou com o e-mail", () => {
    expect(passwordProblem("abc")).toMatch(/8 caracteres/);
    expect(passwordProblem("Senha123")).toMatch(/comum/);
    expect(passwordProblem("joaosilva!!22", "joaosilva@x.com")).toMatch(/e-mail/);
    expect(passwordProblem("aaaaaaaaaa")).toMatch(/Varie/);
  });
  it("frases longas são fortes", () => {
    expect(passwordStrength("cavalo bateria grampo azul").score).toBe(4);
    expect(passwordStrength("senha12345").score).toBeGreaterThanOrEqual(2);
    expect(passwordStrength("").score).toBe(0);
  });
});
