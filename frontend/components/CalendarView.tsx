"use client";
import { useState } from "react";
import { PRIORITY_LABEL, taskCode, todayIso, type Snapshot, type Task } from "@/features/board/model";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function CalendarView({
  snap,
  tasks,
  onOpenTask,
}: {
  snap: Snapshot;
  tasks: Task[];
  onOpenTask: (task: Task) => void;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0..11
  const today = todayIso();

  function prevMonth() {
    if (month === 0) {
      setYear(year - 1);
      setMonth(11);
    } else setMonth(month - 1);
  }

  function nextMonth() {
    if (month === 11) {
      setYear(year + 1);
      setMonth(0);
    } else setMonth(month + 1);
  }

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // "novembro de 2026" → "Novembro de 2026" (antes o text-transform virava "Novembro De 2026")
  const rawMonth = new Date(year, month, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const monthLabel = rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1);

  const byDate = new Map<string, Task[]>();
  const unscheduled: Task[] = [];
  for (const t of tasks) {
    if (!t.dueDate) unscheduled.push(t);
    else {
      const list = byDate.get(t.dueDate) ?? [];
      list.push(t);
      byDate.set(t.dueDate, list);
    }
  }

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="calendar-layout">
      <div className="calendar-main">
        <div className="calendar-nav">
          <h2 style={{ margin: 0 }}>{monthLabel}</h2>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" onClick={prevMonth}>← Anterior</button>
            <button type="button" onClick={() => { setYear(now.getFullYear()); setMonth(now.getMonth()); }}>
              Hoje
            </button>
            <button type="button" onClick={nextMonth}>Próximo →</button>
          </div>
        </div>

        <div className="calendar-grid" role="grid" aria-label={`Calendário de entregas - ${monthLabel}`}>
          {WEEKDAYS.map((w) => (
            <div key={w} className="cal-head" role="columnheader">{w}</div>
          ))}
          {cells.map((day, idx) => {
            if (day === null) return <div key={`empty-${idx}`} className="cal-cell cal-empty" />;
            const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const dayTasks = byDate.get(iso) ?? [];
            const isToday = iso === today;
            return (
              <div key={iso} className={`cal-cell ${isToday ? "cal-today" : ""}`} role="gridcell">
                <span className="cal-day-num">{day}</span>
                <div className="cal-events">
                  {dayTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`cal-event prio-${t.priority}`}
                      onClick={() => onOpenTask(t)}
                      title={`${taskCode(snap, t)} - ${t.title} (${PRIORITY_LABEL[t.priority]})`}
                    >
                      <strong>{taskCode(snap, t)}</strong> {t.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <aside className="calendar-side" aria-label="Cartões sem prazo">
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Sem prazo ({unscheduled.length})</h3>
        <p className="code" style={{ margin: "0 0 0.75rem" }}>Clique em um cartão para definir data de entrega.</p>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.4rem" }}>
          {unscheduled.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="calendar-side__item"
                onClick={() => onOpenTask(t)}
              >
                <span className="code">{taskCode(snap, t)}</span>
                <div style={{ fontSize: "0.9rem" }}>{t.title}</div>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
