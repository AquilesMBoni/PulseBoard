"use client";
import { useEffect, useRef, useState } from "react";
import { IconFilter, IconSearch, IconX } from "@/components/icons";
import { INITIAL_FILTERS, PRIORITY_LABEL, type FilterState, type Label } from "@/features/board/model";

const DUE_LABEL: Record<string, string> = { OVERDUE: "Atrasadas", TODAY: "Vence hoje", NEXT_7: "Próximos 7 dias", NO_DUE: "Sem prazo" };
type ChipKey = "priority" | "label" | "due" | "assignee";

export function FilterBar({
  filters, onChange, labels, totalCount, filteredCount, people = [], meId,
}: {
  people?: { userId: string; displayName: string }[];
  meId?: string;
  filters: FilterState;
  onChange: (next: FilterState) => void;
  labels: Label[];
  totalCount: number;
  filteredCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState<ChipKey | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  const chips: { key: ChipKey; text: string }[] = [];
  if (filters.priority !== "ALL") chips.push({ key: "priority", text: `Prioridade: ${PRIORITY_LABEL[filters.priority] ?? filters.priority}` });
  if (filters.labelId !== "ALL") chips.push({ key: "label", text: `Etiqueta: ${labels.find((l) => l.id === filters.labelId)?.name ?? "—"}` });
  if (filters.dueFilter !== "ALL") chips.push({ key: "due", text: `Prazo: ${DUE_LABEL[filters.dueFilter]}` });
  if (filters.assignee) {
    const who = filters.assignee === "NONE" ? "sem responsável" : filters.assignee === meId ? "eu" : people.find((p) => p.userId === filters.assignee)?.displayName ?? "—";
    chips.push({ key: "assignee", text: `Responsável: ${who}` });
  }
  const isFiltered = chips.length > 0 || filters.query !== "";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  function removeChip(key: ChipKey) {
    const apply = () => {
      if (key === "assignee") onChange({ ...filters, assignee: undefined });
      else onChange({ ...filters, ...(key === "priority" ? { priority: "ALL" } : key === "label" ? { labelId: "ALL" } : { dueFilter: "ALL" as const }) });
      setLeaving(null);
      toggle.current?.focus(); // o chip some: devolve o foco a um elemento estável
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
    setLeaving(key);
    setTimeout(apply, 120);
  }

  return (
    <section className="pulse-subbar" aria-label="Filtros de cartões">
      <div className="pulse-search">
        <IconSearch width={14} height={14} />
        <label className="sr-only" htmlFor="filter-search">Buscar cartão</label>
        <input
          id="filter-search"
          type="search"
          placeholder="Filtrar por código, título ou descrição"
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
        />
      </div>

      <div className="pulse-popover-wrap" ref={wrap}>
        <button ref={toggle} type="button" className="pulse-filter-btn" aria-expanded={open} aria-controls="filter-panel" onClick={() => setOpen((o) => !o)}>
          <IconFilter width={14} height={14} />
          Filtros
          {chips.length > 0 && <span className="pulse-count-badge" aria-label={`${chips.length} ativos`}>{chips.length}</span>}
        </button>
        {open && (
          <div id="filter-panel" className="pulse-popover">
            <label className="field"><span>Prioridade</span>
              <select id="filter-priority" value={filters.priority} onChange={(e) => onChange({ ...filters, priority: e.target.value })}>
                <option value="ALL">Todas</option>
                {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field"><span>Etiqueta</span>
              <select id="filter-label" value={filters.labelId} onChange={(e) => onChange({ ...filters, labelId: e.target.value })}>
                <option value="ALL">Todas</option>
                {labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
            {people.length > 0 && (
              <label className="field"><span>Responsável</span>
                <select id="filter-assignee" value={filters.assignee ?? ""} onChange={(e) => onChange({ ...filters, assignee: e.target.value || undefined })}>
                  <option value="">Todos</option>
                  {meId && <option value={meId}>Meus cartões</option>}
                  <option value="NONE">Sem responsável</option>
                  {people.filter((p) => p.userId !== meId).map((p) => <option key={p.userId} value={p.userId}>{p.displayName}</option>)}
                </select>
              </label>
            )}
            <label className="field"><span>Prazo</span>
              <select id="filter-due" value={filters.dueFilter} onChange={(e) => onChange({ ...filters, dueFilter: e.target.value as FilterState["dueFilter"] })}>
                <option value="ALL">Qualquer prazo</option>
                {Object.entries(DUE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
        )}
      </div>

      {chips.map((c) => (
        <span key={c.key} className={`pulse-chip ${leaving === c.key ? "pulse-chip--leaving" : ""}`}>
          {c.text}
          <button type="button" aria-label={`Remover filtro ${c.text}`} onClick={() => removeChip(c.key)}><IconX width={12} height={12} /></button>
        </span>
      ))}

      {isFiltered && <button type="button" className="pulse-link-btn" onClick={() => onChange(INITIAL_FILTERS)}>Limpar filtros</button>}

      {/* região viva: o leitor de tela ouve o novo total a cada mudança de filtro */}
      <span className="pulse-subbar__count" role="status">
        Exibindo <strong>{filteredCount}</strong> de <strong>{totalCount}</strong> cartões
      </span>
    </section>
  );
}
