import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, prefToTheme, themeToPref } from "@/lib/theme";

afterEach(() => { document.documentElement.removeAttribute("data-theme"); });

describe("tema <-> preferência da conta", () => {
  it("converte nos dois sentidos", () => {
    expect(prefToTheme("LIGHT")).toBe("light");
    expect(prefToTheme("DARK")).toBe("dark");
    expect(prefToTheme("AUTO")).toBe("auto");
    expect(prefToTheme("qualquer-coisa")).toBe("auto");
    expect(themeToPref("light")).toBe("LIGHT");
    expect(themeToPref("dark")).toBe("DARK");
    expect(themeToPref("auto")).toBe("AUTO");
  });
  it("applyTheme ajusta o atributo, o cookie e avisa o seletor", () => {
    let heard = "";
    window.addEventListener("pb-theme", (e) => { heard = (e as CustomEvent<string>).detail; }, { once: true });
    applyTheme("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.cookie).toContain("pb_theme=dark");
    expect(heard).toBe("dark");
    applyTheme("auto"); // Automático = sem data-theme (o CSS segue o sistema)
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
});
