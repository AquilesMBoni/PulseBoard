"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { Role } from "@/features/board/model";
import { atLeast, type Member } from "./model";

type Ctx = { meId?: string; myRole?: Role; members: Member[]; byId: Map<string, Member>; online: Set<string> };
const TeamCtx = createContext<Ctx>({ members: [], byId: new Map(), online: new Set() });

export function TeamProvider({ value, children }: { value: Omit<Ctx, "byId">; children: ReactNode }) {
  const byId = new Map(value.members.map((m) => [m.userId, m]));
  return <TeamCtx.Provider value={{ ...value, byId }}>{children}</TeamCtx.Provider>;
}

export function useTeamCtx() {
  const c = useContext(TeamCtx);
  return { ...c, canEdit: atLeast(c.myRole ?? "OWNER", "MEMBER"), isAdmin: atLeast(c.myRole ?? "OWNER", "ADMIN") };
}
