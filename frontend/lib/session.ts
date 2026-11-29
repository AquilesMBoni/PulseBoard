import type { QueryClient } from "@tanstack/react-query";
import { logoutSession } from "./api";

/**
 * Apaga tudo o que o navegador guardou da sessão anterior. Antes (v4.0) o cache do React Query
 * sobrevivia ao logout/login: a conta nova via o nome "Maracujá" e a lista de quadros da conta anterior.
 */
export function resetClientState(qc: QueryClient) {
  qc.cancelQueries();
  qc.clear();
  try {
    localStorage.removeItem("pb_recent_cmds"); // chave antiga, sem dono (v4.0)
  } catch { /* navegação privada */ }
}

export async function signOut(qc: QueryClient) {
  await logoutSession();
  resetClientState(qc);
}
