"use client";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { applyTheme, themeToPref, type ThemeChoice } from "@/lib/theme";
import { useInitialTheme } from "@/app/providers";

const sun = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
const moon = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>;
const auto = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" /></svg>;

const OPTIONS = [
  ["light", "Claro", sun],
  ["dark", "Escuro", moon],
  ["auto", "Auto", auto], // rótulo curto para caber na sidebar; o nome acessível completo vem abaixo
] as const;

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const initial = useInitialTheme();
  const [theme, setTheme] = useState<string>(() =>
    typeof document === "undefined" ? initial : document.documentElement.getAttribute("data-theme") ?? "auto");

  // O login e a paleta de comandos aplicam o tema com applyTheme, que dispara este evento
  useEffect(() => {
    const onTheme = (e: Event) => setTheme((e as CustomEvent<string>).detail);
    window.addEventListener("pb-theme", onTheme);
    return () => window.removeEventListener("pb-theme", onTheme);
  }, []);

  function choose(v: ThemeChoice) {
    setTheme(v);
    applyTheme(v);
    // Logado: guarda também na conta (vale em outros dispositivos). Falha de rede não impede a troca local.
    if (getToken()) {
      api("/users/me", { method: "PATCH", body: JSON.stringify({ themePref: themeToPref(v) }) }).catch(() => {});
    }
  }

  return (
    <fieldset className={`theme ${compact ? "theme--compact" : ""}`}>
      <legend className="sr-only">Tema</legend>
      {OPTIONS.map(([v, label, icon]) => (
        <label key={v}>
          <input type="radio" name="theme" value={v} checked={theme === v} onChange={() => choose(v)} />
          <span aria-hidden="true" style={{ display: "inline-flex" }}>{icon}</span>
          <span className="theme-text">{label}</span>
          {v === "auto" && <span className="sr-only"> (seguir o sistema)</span>}
        </label>
      ))}
    </fieldset>
  );
}
