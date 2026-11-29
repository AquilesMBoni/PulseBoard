export type ThemeChoice = "light" | "dark" | "auto";
export const prefToTheme = (pref: string): ThemeChoice => (pref === "LIGHT" ? "light" : pref === "DARK" ? "dark" : "auto");
export const themeToPref = (t: ThemeChoice): "LIGHT" | "DARK" | "AUTO" => (t === "light" ? "LIGHT" : t === "dark" ? "DARK" : "AUTO");

/** Aplica o tema na página, guarda em cookie (o servidor renderiza o tema certo, sem flash) e avisa o ThemeSwitcher. */
export function applyTheme(t: ThemeChoice) {
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
  document.cookie = `pb_theme=${t}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new CustomEvent("pb-theme", { detail: t }));
}
