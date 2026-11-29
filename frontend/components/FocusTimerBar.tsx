"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAnnouncer } from "@/lib/announcer";
import { IconChevronDown, IconStop, IconTimer } from "@/components/icons";
import { taskCode, type FocusSession, type Snapshot } from "@/features/board/model";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (s: number) => (s >= 3600 ? `${pad(Math.floor(s / 3600))}:` : "") + `${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;

/** Dock flutuante do timer de foco (canto inferior direito). Mesma API do componente anterior. */
export function FocusTimerBar({
  snap, selectedTaskId, onSelectTask,
}: {
  snap: Snapshot;
  selectedTaskId: string;
  onSelectTask: (id: string) => void;
}) {
  const qc = useQueryClient();
  const { announce, alert } = useAnnouncer();
  const active = snap.activeFocus;

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"POMODORO" | "STOPWATCH">("POMODORO");
  const [pomodoroMin, setPomodoroMin] = useState(25);
  const [elapsedSec, setElapsedSec] = useState(0);
  const toggle = useRef<HTMLButtonElement>(null);
  const notified = useRef<string | null>(null);

  useEffect(() => {
    if (!active) { setElapsedSec(0); return; }
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - new Date(active.startedAt).getTime()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);

  const startFocus = useMutation({
    mutationFn: (taskId: string) =>
      api<FocusSession>("/focus/start", {
        method: "POST",
        body: JSON.stringify({ taskId, kind, plannedSeconds: kind === "POMODORO" ? pomodoroMin * 60 : null }),
      }),
    onSuccess: (session) => {
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["board", snap.board.id] });
      const t = snap.tasks.find((x) => x.id === session.taskId);
      announce(`Timer de foco iniciado${t ? ` para ${taskCode(snap, t)}` : ""}.`);
    },
    onError: (err) => alert(err instanceof Error ? err.message : "Não foi possível iniciar o timer."),
  });

  const stopFocus = useMutation({
    mutationFn: () => api<FocusSession>("/focus/stop", { method: "POST" }),
    onSuccess: (session) => {
      qc.invalidateQueries({ queryKey: ["board", snap.board.id] });
      announce(`Sessão de foco concluída (${Math.max(1, Math.round((session.durationSeconds ?? 0) / 60))} min registrados).`);
    },
    onError: () => alert("Não foi possível encerrar a sessão de foco."),
  });

  const effectiveTaskId = active?.taskId || selectedTaskId || snap.tasks[0]?.id || "";
  const activeTask = snap.tasks.find((t) => t.id === active?.taskId);

  let display = elapsedSec;
  let completedPomodoro = false;
  if (active?.kind === "POMODORO" && active.plannedSeconds) {
    const remaining = active.plannedSeconds - elapsedSec;
    completedPomodoro = remaining <= 0;
    display = Math.max(0, remaining);
  }

  // Avisa uma única vez, e de forma educada, que o ciclo acabou (o relógio em si nunca é anunciado a cada segundo)
  useEffect(() => {
    if (completedPomodoro && active && notified.current !== active.startedAt) {
      notified.current = active.startedAt;
      announce("Ciclo de foco concluído. Encerre a sessão para registrar o tempo.");
    }
  }, [completedPomodoro, active, announce]);

  if (active) {
    return (
      <aside className={`timer-dock ${completedPomodoro ? "timer-dock--done" : ""}`} aria-label="Sessão de foco ativa">
        <div className="timer-dock__bar">
          <span className="timer-dock__status" aria-hidden="true" />
          <div className="timer-dock__content">
            <span className="timer-dock__label">
              {active.kind === "POMODORO" ? "Pomodoro" : "Cronômetro"}
              {activeTask ? ` · ${taskCode(snap, activeTask)} · ${activeTask.title}` : ""}
            </span>
            <time className="timer-dock__time" role="timer" aria-live="off" dateTime={`PT${Math.floor(display / 60)}M${display % 60}S`}>
              {clock(display)}
            </time>
            {completedPomodoro && <span className="timer-dock__note">Ciclo concluído. Encerre para salvar.</span>}
          </div>
          <button type="button" className="timer-dock__button timer-dock__button--primary" aria-label="Encerrar e salvar sessão" disabled={stopFocus.isPending} onClick={() => stopFocus.mutate()}>
            <IconStop width={14} height={14} />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="timer-dock"
      aria-label="Timer de foco"
      onKeyDown={(e) => { if (e.key === "Escape" && open) { setOpen(false); toggle.current?.focus(); } }}
    >
      {open && (
        <div id="timer-panel" className="timer-dock__panel">
          <label className="field">
            <span>Cartão</span>
            <select id="focus-task-select" value={effectiveTaskId} onChange={(e) => onSelectTask(e.target.value)}>
              {snap.tasks.length === 0 && <option value="">Nenhum cartão no quadro</option>}
              {snap.tasks.map((t) => <option key={t.id} value={t.id}>{taskCode(snap, t)} · {t.title}</option>)}
            </select>
          </label>
          <div className="row-2">
            <label className="field">
              <span>Modo</span>
              <select id="focus-kind-select" value={kind} onChange={(e) => setKind(e.target.value as "POMODORO" | "STOPWATCH")}>
                <option value="POMODORO">Pomodoro</option>
                <option value="STOPWATCH">Cronômetro livre</option>
              </select>
            </label>
            {kind === "POMODORO" && (
              <label className="field">
                <span>Duração</span>
                <select value={pomodoroMin} onChange={(e) => setPomodoroMin(Number(e.target.value))}>
                  {[15, 25, 45, 50].map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </label>
            )}
          </div>
          <button type="button" className="primary" disabled={!effectiveTaskId || startFocus.isPending} onClick={() => effectiveTaskId && startFocus.mutate(effectiveTaskId)}>
            Iniciar foco
          </button>
        </div>
      )}
      <div className="timer-dock__bar timer-dock__bar--idle">
        <button ref={toggle} type="button" className="timer-dock__toggle" aria-expanded={open} aria-controls="timer-panel" onClick={() => setOpen((o) => !o)}>
          <IconTimer width={16} height={16} />
          Iniciar foco
          <IconChevronDown width={14} height={14} />
        </button>
      </div>
    </aside>
  );
}
