"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import { PRIORITY_LABEL, type AnalyticsData, type Me, type WeeklyPoint } from "@/features/board/model";

const isoDaysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function AnalyticsView({ boardId }: { boardId: string }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const invalid = !!from && !!to && from > to;
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const query = qs.toString();

  const { data, isPending, isFetching, error } = useQuery({
    queryKey: ["board-analytics", boardId, from, to],
    queryFn: () => api<AnalyticsData>(`/boards/${boardId}/analytics${query ? `?${query}` : ""}`),
    enabled: !invalid,
    placeholderData: keepPreviousData, // mantém os números na tela enquanto o novo período carrega
  });
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/users/me"), staleTime: 5 * 60_000 });

  const preset = (days: number | null) => {
    setFrom(days === null ? "" : isoDaysAgo(days));
    setTo(days === null ? "" : isoDaysAgo(0));
  };

  const maxCol = Math.max(1, ...(data?.byColumn.map((c) => c.count) ?? [1]));
  const maxPrio = Math.max(1, ...(data?.byPriority.map((p) => p.count) ?? [1]));

  return (
    <section className="analytics-wrap" aria-label="Métricas e Analytics do Quadro" aria-busy={isFetching}>
      <fieldset style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "end", border: 0, padding: 0, margin: 0 }}>
        <legend className="code" style={{ marginBottom: "0.4rem" }}>Período (concluídas, Cycle/Lead Time e foco)</legend>
        <button type="button" aria-pressed={!from && !to} className={!from && !to ? "primary" : ""} onClick={() => preset(null)}>Últimas 8 semanas</button>
        <button type="button" onClick={() => preset(30)}>30 dias</button>
        <button type="button" onClick={() => preset(90)}>90 dias</button>
        <label className="field"><span>De</span><input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>Até</span><input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
      </fieldset>
      {invalid && <p role="alert">A data inicial deve ser anterior ou igual à final.</p>}
      {!invalid && error && <p role="alert">Não foi possível carregar os indicadores.</p>}
      {!invalid && isPending && <p>Calculando métricas de fluxo...</p>}

      {data && !invalid && (
        <>
          <div className="kpi-grid">
            <article className="kpi-card">
              <span className="code">Taxa de Conclusão</span>
              <strong className="kpi-val">{data.completionRate}%</strong>
              <span className="code">{data.doneTasks} de {data.totalTasks} cartões concluídos</span>
            </article>
            <article className="kpi-card">
              <span className="code">Cartões Atrasados</span>
              <strong className="kpi-val" style={{ color: data.overdueTasks > 0 ? "var(--warn)" : undefined }}>
                {data.overdueTasks}
              </strong>
              <span className="code">Com prazo vencido e em aberto</span>
            </article>
            <article className="kpi-card">
              <span className="code">Cycle Time Médio</span>
              <strong className="kpi-val">{data.avgCycleTimeHours !== null ? `${data.avgCycleTimeHours}h` : "—"}</strong>
              <span className="code">De Em andamento até Concluído</span>
            </article>
            <article className="kpi-card">
              <span className="code">Lead Time Médio</span>
              <strong className="kpi-val">{data.avgLeadTimeHours !== null ? `${data.avgLeadTimeHours}h` : "—"}</strong>
              <span className="code">Da criação até Concluído</span>
            </article>
            <article className="kpi-card">
              <span className="code">Tempo Total Focado</span>
              <strong className="kpi-val">{data.totalFocusedMinutes} min</strong>
              <span className="code">Sessões Pomodoro e Cronômetro</span>
            </article>
          </div>

          <WeeklySection points={data.weekly} timezone={me?.timezone} />

          <div className="charts-grid">
            <article className="chart-card">
              <h3>Distribuição por Coluna & WIP</h3>
              <svg
                viewBox={`0 0 420 ${Math.max(120, data.byColumn.length * 46)}`}
                width="100%"
                role="img"
                aria-label="Gráfico de barras de cartões por coluna"
              >
                {data.byColumn.map((c, idx) => {
                  const y = idx * 44 + 10;
                  const barW = Math.round((c.count / maxCol) * 210);
                  const over = c.wipLimit !== null && c.count > c.wipLimit;
                  return (
                    <g key={c.columnId} transform={`translate(0, ${y})`}>
                      <text x="0" y="18" fill="currentColor" fontSize="13">{c.name}</text>
                      <rect x="145" y="4" width={Math.max(6, barW)} height="20" rx="10" fill={over ? "#d97706" : "var(--accent)"} />
                      <text x={155 + Math.max(6, barW)} y="18" fill="currentColor" fontSize="13">
                        {c.count}{c.wipLimit !== null ? `/${c.wipLimit}` : ""}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </article>

            <article className="chart-card">
              <h3>Cartões por Prioridade</h3>
              <svg viewBox="0 0 420 190" width="100%" role="img" aria-label="Gráfico de barras de cartões por prioridade">
                {data.byPriority.map((p, idx) => {
                  const y = idx * 44 + 10;
                  const barW = Math.round((p.count / maxPrio) * 210);
                  return (
                    <g key={p.priority} transform={`translate(0, ${y})`}>
                      <text x="0" y="18" fill="currentColor" fontSize="13">{PRIORITY_LABEL[p.priority] ?? p.priority}</text>
                      <rect x="145" y="4" width={Math.max(6, barW)} height="20" rx="10" fill="var(--accent)" />
                      <text x={155 + Math.max(6, barW)} y="18" fill="currentColor" fontSize="13">{p.count}</text>
                    </g>
                  );
                })}
              </svg>
            </article>
          </div>
        </>
      )}
    </section>
  );
}

/** Concluídas x criadas por semana. Barra cheia = concluídas; contorno = criadas (não depende só de cor). */
function WeeklySection({ points, timezone }: { points: WeeklyPoint[]; timezone?: string }) {
  const W = 560, H = 210, padL = 28, padT = 12, padB = 34;
  const plotH = H - padT - padB;
  const max = Math.max(1, ...points.flatMap((p) => [p.completed, p.created]));
  const slot = (W - padL) / Math.max(1, points.length);
  const bw = Math.min(18, slot / 2 - 3);
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const summary = points.map((p) => `semana de ${dm(p.weekStart)}: ${p.completed} concluídas, ${p.created} criadas`).join("; ");

  return (
    <article className="chart-card">
      <h3>Evolução semanal</h3>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Gráfico de barras por semana. ${summary}`}>
        <line x1={padL} y1={padT + plotH} x2={W} y2={padT + plotH} stroke="var(--border)" />
        <text x="0" y={padT + 8} fill="currentColor" fontSize="11">{max}</text>
        {points.map((p, i) => {
          const cx = padL + slot * i + slot / 2;
          return (
            <g key={p.weekStart}>
              <rect x={cx - bw - 1} y={y(p.completed)} width={bw} height={padT + plotH - y(p.completed)} rx="4" fill="var(--accent)" />
              <rect x={cx + 1} y={y(p.created)} width={bw} height={padT + plotH - y(p.created)} rx="4" fill="none" stroke="var(--accent)" strokeWidth="2" />
              <text x={cx} y={H - 14} textAnchor="middle" fill="currentColor" fontSize="11">{dm(p.weekStart)}</text>
            </g>
          );
        })}
      </svg>
      <p className="code" style={{ display: "flex", gap: "1rem", margin: "0.25rem 0" }}>
        <span><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" fill="var(--accent)" /></svg> Concluídas</span>
        <span><svg width="12" height="12" aria-hidden="true"><rect x="1" y="1" width="10" height="10" fill="none" stroke="var(--accent)" strokeWidth="2" /></svg> Criadas</span>
        <span>Semanas começam na segunda{timezone ? ` (fuso ${timezone})` : ""}</span>
      </p>
      <details>
        <summary>Ver tabela de dados</summary>
        <div style={{ overflowX: "auto" }}>
          <table>
            <caption className="sr-only">Dados da evolução semanal</caption>
            <thead>
              <tr><th scope="col">Semana de</th><th scope="col">Concluídas</th><th scope="col">Criadas</th><th scope="col">Cycle médio (h)</th><th scope="col">Foco (min)</th></tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.weekStart}>
                  <th scope="row">{br(p.weekStart)}</th><td>{p.completed}</td><td>{p.created}</td><td>{p.avgCycleHours ?? "—"}</td><td>{p.focusedMinutes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </article>
  );
}
