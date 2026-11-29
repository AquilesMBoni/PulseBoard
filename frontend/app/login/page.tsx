"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { api, setToken } from "@/lib/api";
import type { Me } from "@/features/board/model";
import { applyTheme, prefToTheme } from "@/lib/theme";
import { passwordProblem, passwordStrength } from "@/lib/password";
import { resetClientState } from "@/lib/session";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { Brand } from "@/components/Brand";

type Mode = "login" | "register";

export default function Login() {
  const router = useRouter();
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("login");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const ids = { pw: useId(), meter: useId(), caps: useId() };
  const strength = passwordStrength(password, email);

  async function enter(path: "/auth/login" | "/auth/register" | "/auth/demo", body?: string) {
    setError("");
    setLoading(true);
    try {
      const r = await api<{ accessToken: string }>(path, { method: "POST", body }, false);
      resetClientState(qc); // nada da conta anterior pode aparecer para a nova
      setToken(r.accessToken);
      try { // a preferência de tema da conta vale em qualquer dispositivo
        applyTheme(prefToTheme((await api<Me>("/users/me")).themePref));
      } catch { /* sem perfil, mantém o tema local */ }
      const boards = await api<{ id: string }[]>("/boards");
      const id =
        boards[0]?.id ??
        (
          await api<{ id: string }>("/boards", {
            method: "POST",
            body: JSON.stringify({ name: "Meu primeiro quadro", key: "PB" }),
          })
        ).id;
      router.push(`/boards/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na autenticação");
    } finally {
      setLoading(false);
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (mode === "register") {
      const problem = passwordProblem(password, email);
      if (problem) { setError(problem); return; }
      enter("/auth/register", JSON.stringify({ displayName: f.get("displayName"), email, password }));
    } else {
      enter("/auth/login", JSON.stringify({ email, password }));
    }
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError("");
  }

  const onPwKey = (e: KeyboardEvent<HTMLInputElement>) => setCapsOn(e.getModifierState?.("CapsLock") ?? false);

  return (
    <>
    <header className="top">
      <Brand />
      <ThemeSwitcher />
    </header>
    <div className="auth-wrap">
      <section className="auth-hero" aria-labelledby="auth-title">
        <span className="auth-hero__tag">Kanban acessível · WCAG 2.2 AA</span>
        <h1 id="auth-title">Clareza para tudo o que está em movimento.</h1>
        <p>Quadros, timer de foco, métricas de fluxo e um assistente que responde sobre os seus cartões. Tudo navegável por teclado.</p>
        <div className="auth-hero__scene" aria-hidden="true">
          <span className="clay-blob clay-blob--a"><i /><i /><i /></span>
          <span className="clay-blob clay-blob--b"><i /><i /><i /></span>
          <span className="clay-blob clay-blob--c"><i /><i /><i /></span>
          <span className="clay-orb" />
        </div>
        <ul className="auth-hero__features">
          <li>Paleta de comandos (Ctrl+K)</li>
          <li>Assistente Pulse</li>
          <li>Senhas com Argon2id</li>
        </ul>
      </section>

      <section className="auth-card" aria-labelledby="auth-form-title">
        <div className="auth-switch" role="group" aria-label="Escolha entre entrar e criar conta">
          <button type="button" aria-pressed={mode === "login"} onClick={() => switchMode("login")}>Entrar</button>
          <button type="button" aria-pressed={mode === "register"} onClick={() => switchMode("register")}>Criar conta</button>
        </div>
        <h2 id="auth-form-title">{mode === "login" ? "Bem-vindo de volta" : "Crie sua conta"}</h2>

        <form onSubmit={submit}>
          {mode === "register" && (
            <label className="field">
              <span>Nome de exibição</span>
              <input name="displayName" type="text" autoComplete="nickname" maxLength={80} required />
            </label>
          )}
          <label className="field">
            <span>E-mail</span>
            <input name="email" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <div className="field">
            <label htmlFor={ids.pw} className="field-label">Senha{mode === "register" && " (mín. 8 caracteres)"}</label>
            <div className="pw-field">
              <input
                id={ids.pw}
                name="password"
                type={showPw ? "text" : "password"}
                minLength={mode === "register" ? 8 : undefined}
                maxLength={128}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={onPwKey}
                onKeyDown={onPwKey}
                aria-describedby={[mode === "register" ? ids.meter : "", capsOn ? ids.caps : ""].filter(Boolean).join(" ") || undefined}
              />
              <button type="button" className="pw-toggle" aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>
                {showPw ? "Ocultar" : "Mostrar"}<span className="sr-only"> senha</span>
              </button>
            </div>
            {capsOn && <p id={ids.caps} className="caps-warning">Caps Lock está ativado.</p>}
            {mode === "register" && (
              <div id={ids.meter}>
                <div className="pw-meter" data-score={strength.score} aria-hidden="true"><span /><span /><span /><span /></div>
                <p className="pw-feedback" aria-live="polite">
                  {password ? `Força: ${strength.label}${strength.problem ? `. ${strength.problem}` : ""}` : "Dica: uma frase com 3 ou 4 palavras é forte e fácil de lembrar."}
                </p>
              </div>
            )}
          </div>

          <button className="primary" type="submit" disabled={loading}>
            {loading ? "Aguarde…" : mode === "login" ? "Entrar" : "Cadastrar e entrar"}
          </button>
        </form>

        {error && <p role="alert" className="auth-error">{error}</p>}

        <div className="auth-divider">ou</div>
        <button type="button" className="auth-demo" onClick={() => enter("/auth/demo")} disabled={loading}>
          Usar dados de exemplo (Demo)
        </button>
        <p className="auth-note">
          Cria uma conta demo só deste navegador, com um quadro, uma equipe de exemplo, chat e notificações. Ao voltar, você entra na mesma conta.
        </p>
        <p className="auth-security">
          <span aria-hidden="true">🔒</span>
          <span>As senhas são guardadas só como hash Argon2id com sal único; depois de 5 tentativas erradas o login é bloqueado por alguns minutos.</span>
        </p>
      </section>
    </div>
    </>
  );
}
