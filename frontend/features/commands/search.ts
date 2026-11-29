import { fold } from "@/lib/text";

export type Command = {
  id: string;
  group: string;
  label: string;
  /** Sinônimos que a busca também aceita (ex.: "dark" para o tema escuro). */
  keywords?: string;
  /** Ícone curto (emoji ou caractere) exibido numa "pastilha" de argila. */
  icon?: string;
  /** Atalho exibido à direita (apenas informativo). */
  shortcut?: string[];
  disabled?: boolean;
  action: () => void;
};

/**
 * Pontua um comando para a consulta: todas as palavras precisam aparecer (sem acento, sem caixa).
 * Começo de palavra vale mais que meio de palavra; acerto no rótulo vale mais que nos sinônimos.
 * Devolve -1 quando não casa.
 */
export function scoreCommand(c: Command, query: string): number {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return 0;
  const label = fold(c.label);
  const extra = fold(`${c.group} ${c.keywords ?? ""}`);
  let score = 0;
  for (const t of terms) {
    const inLabel = label.indexOf(t);
    const inExtra = extra.indexOf(t);
    if (inLabel < 0 && inExtra < 0) return -1;
    if (inLabel === 0) score += 6;
    else if (inLabel > 0) score += new RegExp(`(^|[\\s—(-])${escapeRe(t)}`).test(label) ? 4 : 2;
    else score += 1;
  }
  return score;
}

/** Filtra e ordena mantendo a ordem original entre empates (os grupos continuam juntos). */
export function rankCommands(commands: Command[], query: string, limit = 40): Command[] {
  if (!query.trim()) return commands.slice(0, limit);
  return commands
    .map((c, i) => ({ c, i, s: scoreCommand(c, query) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.c);
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Recentes por usuário: no mesmo navegador, uma conta não vê os comandos (e ids de quadros) de outra. */
const recentKey = (userId?: string) => `pb_recent_cmds:${userId ?? "anon"}`;

export function loadRecent(userId?: string): string[] {
  try {
    const raw = localStorage.getItem(recentKey(userId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function pushRecent(id: string, userId?: string) {
  try {
    const next = [id, ...loadRecent(userId).filter((x) => x !== id)].slice(0, 5);
    localStorage.setItem(recentKey(userId), JSON.stringify(next));
  } catch { /* navegação privada: tudo bem não lembrar */ }
}
