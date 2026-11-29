import type { Role } from "@/features/board/model";

export type Member = {
  userId: string;
  displayName: string;
  email: string;
  avatar: string | null;
  role: Role;
  roleLabel: string;
  /** Cargo (texto livre, ex.: "Designer de Produto"). */
  title: string | null;
  joinedAt: string;
  online: boolean;
  lastSeen: string | null;
};
export type Invite = { id: string; email: string; role: Role; title: string | null; createdAt: string };
export type TeamData = { myRole: Role; members: Member[]; invites: Invite[] };
export type Presence = { online: string[]; unreadChat: number; unreadNotifications: number };
export type ChatMessage = { id: string; authorId: string; body: string; createdAt: string };
export type AppNotification = {
  id: string; type: string; text: string; boardId: string | null; taskId: string | null;
  actorId: string | null; actorName: string | null; actorAvatar: string | null; createdAt: string; read: boolean;
};

export const ROLE_LABEL: Record<Role, string> = { OWNER: "Proprietário", ADMIN: "Administrador", MEMBER: "Membro", VIEWER: "Observador" };
export const ROLE_HINT: Record<Role, string> = {
  OWNER: "Controle total; único que gerencia administradores",
  ADMIN: "Gerencia membros, colunas e importação",
  MEMBER: "Cria, edita, move e atribui cartões",
  VIEWER: "Só visualiza, exporta CSV e conversa no chat",
};
const RANK: Record<Role, number> = { VIEWER: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 };
export const atLeast = (r: Role | null | undefined, min: Role) => !!r && RANK[r] >= RANK[min];

/** Espelho das regras do servidor (Role.java), só para esconder botões que dariam 403. */
export function canGrant(actor: Role | undefined, next: Role) {
  if (next === "OWNER") return false;
  if (next === "ADMIN") return actor === "OWNER";
  return atLeast(actor, "ADMIN");
}
export function canManage(actor: Role | undefined, target: Role, next: Role | null) {
  if (target === "OWNER") return false;
  if (target === "ADMIN" && actor !== "OWNER") return false;
  if (next && !canGrant(actor, next)) return false;
  return atLeast(actor, "ADMIN");
}

// ---------- Menções: @[Nome](userId) ----------
const MENTION = /@\[([^\]\n]{1,80})\]\(([0-9a-fA-F-]{8,40})\)/g;
export type ChatPart = { kind: "text"; text: string } | { kind: "mention"; name: string; userId: string };

export function parseMessage(body: string): ChatPart[] {
  const parts: ChatPart[] = [];
  let last = 0;
  for (const m of body.matchAll(MENTION)) {
    if (m.index! > last) parts.push({ kind: "text", text: body.slice(last, m.index) });
    parts.push({ kind: "mention", name: m[1], userId: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < body.length) parts.push({ kind: "text", text: body.slice(last) });
  return parts;
}

/** Troca "@Nome" digitado pelo token, para os nomes escolhidos na lista de sugestões. */
export function encodeMentions(text: string, picked: Member[]): string {
  let out = text;
  for (const m of [...picked].sort((a, b) => b.displayName.length - a.displayName.length)) {
    out = out.split(`@${m.displayName}`).join(`@[${m.displayName}](${m.userId})`);
  }
  return out;
}

/** Iniciais e cor estável para o avatar sem foto. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
const HUES = [262, 200, 160, 24, 330, 45, 290, 180];
export function hueFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

/** "agora", "há 5 min", "há 2 h", "ontem", "12/03". */
export function relativeTime(iso: string, now = Date.now()) {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  if (h < 48) return "ontem";
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}
