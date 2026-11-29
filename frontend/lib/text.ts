/** Texto para comparação: minúsculo e sem acentos ("Calendário" e "calendario" passam a casar). */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Remove a pontuação comum e espaços repetidos (útil para entender perguntas do chatbot). */
export function words(s: string): string[] {
  return fold(s).replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter(Boolean);
}
