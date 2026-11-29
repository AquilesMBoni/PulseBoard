import type { BoardSummary } from "@/features/board/model";

export type FolderKind = "PERSONAL" | "PROJECT";
export type Folder = {
  id: string;
  name: string;
  kind: FolderKind;
  colorToken: string;
  position: string;
  boardCount: number;
  createdAt: string;
};

export const FOLDER_COLORS = ["indigo", "violet", "blue", "cyan", "teal", "green", "amber", "orange", "rose", "slate"] as const;
export const COLOR_LABEL: Record<string, string> = {
  indigo: "Índigo", violet: "Violeta", blue: "Azul", cyan: "Ciano", teal: "Verde-azulado",
  green: "Verde", amber: "Âmbar", orange: "Laranja", rose: "Rosa", slate: "Cinza",
};

export type FolderGroup = { id: string | null; name: string; kind: FolderKind | "NONE"; colorToken: string; boards: BoardSummary[] };

/**
 * Agrupa os quadros nas pastas da pessoa, na ordem: pessoal, pastas de projeto e, por último,
 * "Sem pasta" (que só aparece quando tem algo dentro). Quadros cuja pasta sumiu caem em "Sem pasta".
 */
export function groupBoards(folders: Folder[], boards: BoardSummary[]): FolderGroup[] {
  const known = new Set(folders.map((f) => f.id));
  const ordered = [...folders].sort((a, b) =>
    (a.kind === "PERSONAL" ? 0 : 1) - (b.kind === "PERSONAL" ? 0 : 1) || a.position.localeCompare(b.position));
  const byFolder = new Map<string, BoardSummary[]>(ordered.map((f) => [f.id, []]));
  const loose: BoardSummary[] = [];
  const sorted = [...boards].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, "pt-BR"));
  for (const b of sorted) {
    if (b.folderId && known.has(b.folderId)) byFolder.get(b.folderId)!.push(b);
    else loose.push(b);
  }
  const groups: FolderGroup[] = ordered.map((f) => ({
    id: f.id, name: f.name, kind: f.kind, colorToken: f.colorToken, boards: byFolder.get(f.id) ?? [],
  }));
  if (loose.length) groups.push({ id: null, name: "Sem pasta", kind: "NONE", colorToken: "slate", boards: loose });
  return groups;
}
