"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { INITIAL_FILTERS, type FilterState } from "./model";

export type ViewMode = "board" | "list" | "calendar" | "analytics";
const VIEWS: ViewMode[] = ["board", "list", "calendar", "analytics"];
const DUE: FilterState["dueFilter"][] = ["ALL", "OVERDUE", "TODAY", "NEXT_7", "NO_DUE"];

// Funções puras (testáveis): URL <-> estado
export function parseView(p: URLSearchParams): ViewMode {
  const v = p.get("view") as ViewMode;
  return VIEWS.includes(v) ? v : "board";
}
export function parseFilters(p: URLSearchParams): FilterState {
  const due = p.get("due") as FilterState["dueFilter"];
  return {
    query: p.get("q") ?? "",
    priority: p.get("prio") ?? INITIAL_FILTERS.priority,
    labelId: p.get("label") ?? INITIAL_FILTERS.labelId,
    dueFilter: DUE.includes(due) ? due : INITIAL_FILTERS.dueFilter,
    ...(p.get("who") ? { assignee: p.get("who")! } : {}),
  };
}
export function toQuery(view: ViewMode, f: FilterState): string {
  const p = new URLSearchParams(); // valores padrão ficam fora da URL
  if (view !== "board") p.set("view", view);
  if (f.query) p.set("q", f.query);
  if (f.priority !== "ALL") p.set("prio", f.priority);
  if (f.labelId !== "ALL") p.set("label", f.labelId);
  if (f.dueFilter !== "ALL") p.set("due", f.dueFilter);
  if (f.assignee) p.set("who", f.assignee);
  return p.toString();
}

/** Visão e filtros na URL (compartilhável, Voltar funciona). A digitação é local e vai para a URL com debounce. */
export function useBoardUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlKey = params.toString();
  const [view, setViewState] = useState<ViewMode>(() => parseView(params));
  const [filters, setFiltersState] = useState<FilterState>(() => parseFilters(params));
  const current = useRef({ view, filters });
  const lastWritten = useRef(urlKey);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { // mudança externa (Voltar/Avançar, link colado): a URL manda
    if (urlKey !== lastWritten.current) {
      lastWritten.current = urlKey;
      current.current = { view: parseView(params), filters: parseFilters(params) };
      setViewState(current.current.view);
      setFiltersState(current.current.filters);
    }
  }, [urlKey, params]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const write = useCallback(() => {
    const qs = toQuery(current.current.view, current.current.filters);
    lastWritten.current = qs;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [router, pathname]);

  const setView = useCallback((v: ViewMode) => { current.current.view = v; setViewState(v); write(); }, [write]);
  const setFilters = useCallback((f: FilterState) => {
    current.current.filters = f; setFiltersState(f);
    clearTimeout(timer.current); timer.current = setTimeout(write, 300);
  }, [write]);

  return { view, setView, filters, setFilters };
}
