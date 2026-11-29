// Cartões concluídos há instantes: o CardView usa isto para tocar a animação de conclusão uma única vez.
const recent = new Set<string>();
export function markCompleted(id: string) {
  recent.add(id);
  setTimeout(() => recent.delete(id), 1500);
}
export const wasJustCompleted = (id: string) => recent.has(id);
