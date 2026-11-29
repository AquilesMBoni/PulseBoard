"use client";
import { useEffect, useId, useState, type FormEvent } from "react";
import { api, setToken } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import { passwordProblem, passwordStrength } from "@/lib/password";

/** true quando a página está rodando dentro do app Electron (ver desktop/preload.js). */
function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => { setDesktop(!!(window as { pulseboardDesktop?: unknown }).pulseboardDesktop); }, []);
  return desktop;
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

/** Troca de senha: o servidor confere a atual, grava a nova em Argon2id e encerra as outras sessões. */
export function ChangePasswordModal({ email, onClose }: { email?: string; onClose: () => void }) {
  const { announce } = useAnnouncer();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const meterId = useId();
  const strength = passwordStrength(next, email);
  useEscape(onClose);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const problem = passwordProblem(next, email);
    if (problem) return setError(problem);
    if (next !== confirm) return setError("A confirmação não confere com a nova senha.");
    if (next === current) return setError("A nova senha precisa ser diferente da atual.");
    setSaving(true);
    try {
      const r = await api<{ accessToken: string }>("/users/me/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      setToken(r.accessToken);
      announce("Senha alterada. As outras sessões foram encerradas.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível alterar a senha.");
    } finally {
      setSaving(false);
    }
  }

  const type = show ? "text" : "password";
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pw-title" onClick={onClose}>
      <form className="modal-panel" style={{ maxWidth: 440, display: "grid", gap: 14 }} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 id="pw-title" style={{ margin: 0 }}>Alterar senha</h2>
        <p className="muted-text" style={{ margin: 0, fontSize: 13 }}>
          A nova senha é gravada como hash Argon2id. Por segurança, os outros dispositivos conectados precisarão entrar de novo.
        </p>
        <label className="field"><span>Senha atual</span>
          <input type={type} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoFocus maxLength={128} />
        </label>
        <label className="field"><span>Nova senha</span>
          <input type={type} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} maxLength={128} aria-describedby={meterId} />
        </label>
        <div id={meterId}>
          <div className="pw-meter" data-score={strength.score} aria-hidden="true"><span /><span /><span /><span /></div>
          <p className="pw-feedback" aria-live="polite">{next ? `Força: ${strength.label}${strength.problem ? `. ${strength.problem}` : ""}` : "Mínimo de 8 caracteres; frases longas são as mais fortes."}</p>
        </div>
        <label className="field"><span>Confirmar nova senha</span>
          <input type={type} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required maxLength={128} />
        </label>
        <label style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar senhas
        </label>
        {error && <p role="alert" className="auth-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="submit" className="primary" disabled={saving}>{saving ? "Salvando…" : "Alterar senha"}</button>
        </div>
      </form>
    </div>
  );
}

const SHORTCUTS: [string[], string][] = [
  [["Ctrl", "K"], "Abrir ou fechar a paleta de comandos"],
  [["↑", "↓"], "Navegar na paleta de comandos"],
  [["Enter"], "Executar o comando selecionado"],
  [["Esc"], "Fechar paleta, menus, painéis e o assistente"],
  [["Espaço"], "Pegar ou soltar o cartão (com o foco na alça ⠿)"],
  [["←", "→", "↑", "↓"], "Mover o cartão pego pelo teclado"],
  [["Tab"], "Percorrer controles (o foco nunca fica escondido sob as barras)"],
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  const isDesktop = useIsDesktop();
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sc-title" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="sc-title" style={{ margin: 0 }}>Atalhos de teclado</h2>
          <button type="button" onClick={onClose} autoFocus>Fechar</button>
        </div>
        <ul className="shortcut-list">
          {SHORTCUTS.map(([keys, text]) => (
            <li key={text}>
              <span>{text}</span>
              <span style={{ display: "inline-flex", gap: 4 }}>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
            </li>
          ))}
        </ul>
        {isDesktop && (
          <p className="muted-text" style={{ fontSize: 13 }}>
            No app de desktop você também tem <kbd>Ctrl</kbd> <kbd>+</kbd> e <kbd>Ctrl</kbd> <kbd>-</kbd> para o zoom e <kbd>F11</kbd> para tela cheia (menu Exibir).
          </p>
        )}
        <p className="muted-text" style={{ fontSize: 13, marginBottom: 0 }}>Dica: na paleta, digite o que quer fazer em português, sem se preocupar com acentos: “atrasados”, “tema escuro”, “exportar”, “APP-4”.</p>
      </div>
    </div>
  );
}
