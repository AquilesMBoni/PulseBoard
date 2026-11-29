"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { IconSearch } from "@/components/icons";
import { loadRecent, pushRecent, rankCommands, type Command } from "@/features/commands/search";

type Row = { kind: "group"; label: string } | { kind: "cmd"; cmd: Command; index: number };

/**
 * Paleta de comandos (Ctrl + K) no padrão combobox + listbox.
 * Busca sem acento e por várias palavras; sem consulta, mostra os recentes e os comandos agrupados.
 * Com consulta, inclui os cartões e ações dinâmicas (criar cartão, perguntar ao assistente).
 */
export function CommandPalette({
  open,
  onClose,
  commands,
  taskCommands,
  dynamicCommands,
  userId,
}: {
  userId?: string;
  open: boolean;
  onClose: () => void;
  commands: Command[];
  taskCommands: Command[];
  dynamicCommands: (query: string) => Command[];
}) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setSelectedIndex(0);
      setRecent(loadRecent(userId));
    }
  }, [open, userId]);

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const byId = new Map(commands.map((c) => [c.id, c]));
      const recents = recent.map((id) => byId.get(id)).filter((c): c is Command => !!c && !c.disabled);
      return { recents, list: commands.filter((c) => !c.disabled) };
    }
    const ranked = rankCommands([...commands.filter((c) => !c.disabled), ...taskCommands], q, 30);
    return { recents: [] as Command[], list: [...ranked, ...dynamicCommands(q)] };
  }, [query, commands, taskCommands, dynamicCommands, recent]);

  // Linhas da lista: cabeçalhos de grupo (apresentação) + opções selecionáveis
  const { rows, flat } = useMemo(() => {
    const rows: Row[] = [];
    const flat: Command[] = [];
    const push = (cmd: Command) => { rows.push({ kind: "cmd", cmd, index: flat.length }); flat.push(cmd); };
    if (results.recents.length) {
      rows.push({ kind: "group", label: "Recentes" });
      results.recents.forEach(push);
    }
    let lastGroup = "";
    for (const c of results.list) {
      if (!query.trim() && c.group !== lastGroup) rows.push({ kind: "group", label: c.group });
      lastGroup = c.group;
      push(c);
    }
    return { rows, flat };
  }, [results, query]);

  if (!open) return null;

  const active = flat[Math.min(selectedIndex, flat.length - 1)];
  const optionId = (c: Command, i: number) => `cmd-opt-${i}-${c.id.replace(/[^\w-]/g, "")}`;

  function close() {
    onClose();
    requestAnimationFrame(() => returnFocus.current?.focus?.());
  }

  function run(c: Command | undefined) {
    if (!c || c.disabled) return;
    if (!c.id.startsWith("dyn-")) pushRecent(c.id, userId);
    onClose();
    c.action();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Paleta de comandos" onClick={close}>
      <div className="cmd-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-search">
          <IconSearch width={18} height={18} />
          <label className="sr-only" htmlFor="cmd-input">Buscar comando ou cartão</label>
          <input
            id="cmd-input"
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-list"
            aria-autocomplete="list"
            aria-activedescendant={active ? optionId(active, flat.indexOf(active)) : undefined}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
            placeholder="O que você quer fazer? Ex.: atrasados, tema escuro, APP-4…"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); close(); }
              else if (e.key === "ArrowDown") { e.preventDefault(); setSelectedIndex((i) => Math.min(flat.length - 1, i + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSelectedIndex((i) => Math.max(0, i - 1)); }
              else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); setSelectedIndex(0); }
              else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); setSelectedIndex(flat.length - 1); }
              else if (e.key === "PageDown") { e.preventDefault(); setSelectedIndex((i) => Math.min(flat.length - 1, i + 8)); }
              else if (e.key === "PageUp") { e.preventDefault(); setSelectedIndex((i) => Math.max(0, i - 8)); }
              else if (e.key === "Enter") { e.preventDefault(); run(active); }
            }}
          />
        </div>
        <ul id="cmd-list" className="cmd-list" role="listbox" aria-label="Resultados">
          {flat.length === 0 ? (
            <li role="presentation" className="pulse-empty">Nenhum resultado. Tente outra palavra.</li>
          ) : (
            rows.map((row, r) =>
              row.kind === "group" ? (
                <li key={`g-${row.label}-${r}`} role="presentation" className="cmd-group" aria-hidden="true">{row.label}</li>
              ) : (
                <li key={`${row.cmd.id}-${row.index}`} role="presentation">
                  <button
                    type="button"
                    role="option"
                    id={optionId(row.cmd, row.index)}
                    aria-selected={row.cmd === active}
                    tabIndex={-1}
                    ref={(el) => { if (row.cmd === active) el?.scrollIntoView({ block: "nearest" }); }}
                    className={`cmd-item ${row.cmd === active ? "cmd-active" : ""}`}
                    onMouseEnter={() => setSelectedIndex(row.index)}
                    onClick={() => run(row.cmd)}
                  >
                    <span className="cmd-item__main">
                      <span className="cmd-item__icon" aria-hidden="true">{row.cmd.icon ?? "›"}</span>
                      <span className="cmd-item__label">{row.cmd.label}</span>
                      <span className="sr-only">, {row.cmd.group}</span>
                    </span>
                    <span className="cmd-item__hint" aria-hidden="true">
                      {row.cmd.shortcut
                        ? row.cmd.shortcut.map((k) => <kbd key={k}>{k}</kbd>)
                        : query.trim() ? <span className="code">{row.cmd.group}</span> : null}
                    </span>
                  </button>
                </li>
              )
            )
          )}
        </ul>
        <div className="cmd-footer" aria-hidden="true">
          <span><kbd>↑</kbd> <kbd>↓</kbd> navegar</span>
          <span><kbd>Enter</kbd> executar</span>
          <span><kbd>Esc</kbd> fechar</span>
          <span style={{ marginLeft: "auto" }}>{flat.length} {flat.length === 1 ? "resultado" : "resultados"}</span>
        </div>
        <div className="sr-only" role="status">{query ? `${flat.length} resultados` : ""}</div>
      </div>
    </div>
  );
}
