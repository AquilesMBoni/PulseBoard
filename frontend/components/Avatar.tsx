"use client";
import type { CSSProperties } from "react";
import { hueFor, initials } from "@/features/team/model";

/**
 * Avatar de argila: foto (data URL) ou iniciais sobre uma cor estável por pessoa.
 * Decorativo por padrão (o nome aparece ao lado); passe label para quando ele estiver sozinho.
 */
export function Avatar({ id, name, src, size = 36, online, label }: {
  id: string; name: string; src?: string | null; size?: number; online?: boolean; label?: string;
}) {
  const style = { "--size": `${size}px`, "--hue": hueFor(id) } as CSSProperties;
  return (
    <span className="pulse-avatar" style={style} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      title={label}>
      {src ? <img src={src} alt="" /> : <span className="pulse-avatar__initials">{initials(name)}</span>}
      {online !== undefined && <span className={`pulse-avatar__dot ${online ? "is-online" : ""}`} />}
    </span>
  );
}
