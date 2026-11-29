"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Ctx = { announce: (m: string) => void; alert: (m: string) => void };
const AnnouncerCtx = createContext<Ctx>({ announce() {}, alert() {} });
export const useAnnouncer = () => useContext(AnnouncerCtx);

/** Regiões vivas sempre montadas para suporte imediato a leitores de tela (WCAG 4.1.3). */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");
  const [toastType, setToastType] = useState<"info" | "warn">("info");

  const announce = useCallback((m: string) => {
    setPolite("");
    setToastType("info");
    setTimeout(() => setPolite(m), 40);
    setTimeout(() => setPolite((cur) => (cur === m ? "" : cur)), 4500);
  }, []);

  const alert = useCallback((m: string) => {
    setAssertive("");
    setToastType("warn");
    setTimeout(() => setAssertive(m), 40);
    setTimeout(() => setAssertive((cur) => (cur === m ? "" : cur)), 6500);
  }, []);

  const toastMsg = assertive || polite;

  return (
    <AnnouncerCtx.Provider value={{ announce, alert }}>
      {children}
      <div role="status" aria-live="polite" className="sr-only">{polite}</div>
      <div role="alert" className="sr-only">{assertive}</div>
      {toastMsg && (
        <div className={`toast ${toastType === "warn" ? "toast-warn" : "toast-info"}`} aria-hidden="true">
          {toastMsg}
        </div>
      )}
    </AnnouncerCtx.Provider>
  );
}
