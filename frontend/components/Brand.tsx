import { APP_VERSION } from "@/lib/version";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`pulse-brand ${compact ? "pulse-brand--compact" : ""}`}>
      <span className="pulse-brand__blob" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12h4l2.5-6 4 12 3-8 1.5 2H22" />
        </svg>
      </span>
      <span className="pulse-brand__name">PulseBoard</span>
      <span className="pulse-brand__ver">v{APP_VERSION}</span>
    </span>
  );
}
