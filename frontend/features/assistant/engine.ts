/**
 * Assistente Pulse — motor local (roda no navegador, sem IA externa e sem enviar dados para fora).
 * Entende perguntas em português sobre o quadro aberto e sobre como usar o PulseBoard,
 * e devolve texto + ações clicáveis (abrir cartão, aplicar filtro, criar cartão, iniciar foco…).
 * Funções puras: testadas em tests/assistant.test.ts.
 */
import { PRIORITY_LABEL, taskCode, todayIso, type Column, type FilterState, type Snapshot, type Task } from "@/features/board/model";
import { fold } from "@/lib/text";

export type ViewMode = "board" | "list" | "calendar" | "analytics";
export type UiCommand = "palette" | "shortcuts" | "newColumn" | "exportJson" | "importJson" | "trash" | "changePassword" | "activity" | "team" | "teamChat";

export type AssistantAction =
  | { type: "openTask"; taskId: string; label: string }
  | { type: "setView"; view: ViewMode; label: string }
  | { type: "setFilters"; filters: Partial<FilterState>; label: string }
  | { type: "createTask"; title: string; columnId: string; label: string }
  | { type: "startFocus"; taskId: string; label: string }
  | { type: "command"; command: UiCommand; label: string };

/** Contexto de equipe opcional: quem pergunta e os membros do quadro. */
export type TeamInfo = { meId?: string; members?: { userId: string; displayName: string; title: string | null; online: boolean; roleLabel?: string }[] };

export type AssistantReply = {
  intent: string;
  text: string;
  actions: AssistantAction[];
  suggestions?: string[];
};

export const STARTER_SUGGESTIONS = ["Resumo do quadro", "O que está atrasado?", "O que devo fazer agora?", "Como exportar um backup?"];
const MAX_LIST = 5;

// ---------- utilidades de data e de quadro ----------
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
function daysBetween(fromIso: string, toIso: string) {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}
function addDays(iso: string, n: number) {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function columnOf(snap: Snapshot, t: Task): Column | undefined {
  return snap.columns.find((c) => c.id === t.columnId);
}
function isDone(snap: Snapshot, t: Task) {
  return t.completedAt !== null || columnOf(snap, t)?.category === "DONE";
}
function openTasks(snap: Snapshot) {
  return snap.tasks.filter((t) => !isDone(snap, t));
}
function line(snap: Snapshot, t: Task, extra?: string) {
  const col = columnOf(snap, t)?.name ?? "?";
  const due = t.dueDate ? ` · prazo ${ddmm(t.dueDate)}` : "";
  return `• ${taskCode(snap, t)} — ${t.title} (${col}${due}${extra ? ` · ${extra}` : ""})`;
}
function listReply(snap: Snapshot, intent: string, header: string, tasks: Task[], empty: string, filter?: { filters: Partial<FilterState>; label: string }): AssistantReply {
  if (tasks.length === 0) return { intent, text: empty, actions: [] };
  const shown = tasks.slice(0, MAX_LIST);
  const more = tasks.length > MAX_LIST ? `\n…e mais ${tasks.length - MAX_LIST}.` : "";
  const actions: AssistantAction[] = shown.slice(0, 3).map((t) => ({ type: "openTask", taskId: t.id, label: `Abrir ${taskCode(snap, t)}` }));
  if (filter) actions.push({ type: "setFilters", ...filter });
  return { intent, text: `${header}\n${shown.map((t) => line(snap, t)).join("\n")}${more}`, actions };
}

const PRIO_WEIGHT: Record<string, number> = { URGENT: 50, HIGH: 30, MEDIUM: 10, LOW: 0 };

/** Pontua cartões abertos para sugerir o próximo: prazo vencido/próximo, prioridade e o que já foi começado. */
export function rankNext(snap: Snapshot, today = todayIso()): { task: Task; score: number; reasons: string[] }[] {
  return openTasks(snap)
    .map((t) => {
      const reasons: string[] = [];
      let score = PRIO_WEIGHT[t.priority] ?? 0;
      if (t.priority === "URGENT" || t.priority === "HIGH") reasons.push(`prioridade ${PRIORITY_LABEL[t.priority].toLowerCase()}`);
      if (t.dueDate) {
        const d = daysBetween(today, t.dueDate);
        if (d < 0) { score += 100 + Math.min(30, -d * 5); reasons.push(`atrasado há ${plural(-d, "dia", "dias")}`); }
        else if (d === 0) { score += 60; reasons.push("vence hoje"); }
        else if (d <= 3) { score += 30; reasons.push(`vence em ${plural(d, "dia", "dias")}`); }
      }
      if (columnOf(snap, t)?.category === "DOING") { score += 15; reasons.push("já está em andamento"); }
      const done = t.subtasks.filter((s) => s.done).length;
      if (done > 0 && done < t.subtasks.length) score += 5;
      return { task: t, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.task.number - b.task.number);
}

// ---------- guias de uso ----------
type Guide = { re: RegExp; text: string; actions?: AssistantAction[] };
const GUIDES: Guide[] = [
  { re: /\b(convid|adicionar (pessoa|membro|alguem)|permiss|papel|papeis|acesso|admin|cargo|equipe|time\b)/, text: "Equipe: abra “Equipe e acessos” na barra lateral (ou clique nos avatares no topo). Administradores adicionam pessoas por e-mail, escolhem o papel (Administrador, Membro ou Observador) e o cargo. Quem ainda não tem conta recebe um convite que vale no cadastro. Só o proprietário gerencia administradores." },
  { re: /\b(chat|mensag|mencion|conversa)/, text: "O chat da equipe fica na barra lateral e no ícone de balão no topo. Digite @ para mencionar alguém: a pessoa recebe uma notificação. Observadores também podem conversar." },
  { re: /\b(notifica|aviso|sino)/, text: "As notificações (sino no topo) avisam quando alguém te menciona, te atribui um cartão, conclui um cartão seu, ou muda o seu acesso a um quadro." },
  { re: /\b(senha|seguranc|hash|argon|bcrypt|criptograf|bloque|hmac|assinatura)/, text: "Segurança no PulseBoard:\n• Senhas viram hash Argon2id com sal único (nunca são guardadas em texto). Contas antigas em BCrypt migram sozinhas no próximo login.\n• Os tokens de sessão ficam no banco só como HMAC-SHA256; se um token antigo for reutilizado, todas as sessões caem.\n• Depois de 5 senhas erradas, o login fica bloqueado por alguns minutos.\n• Backups JSON saem assinados (HMAC) e um arquivo alterado é recusado na importação.", actions: [{ type: "command", command: "changePassword", label: "Alterar minha senha" }] },
  { re: /\b(export|backup|import|json|csv|planilha)/, text: "Backup e relatórios: no menu “Mais ações” (…) ou na paleta (Ctrl+K) use “Exportar JSON” (backup completo e assinado), “Exportar CSV” (planilha) ou “Importar JSON”.", actions: [{ type: "command", command: "exportJson", label: "Exportar JSON agora" }, { type: "command", command: "importJson", label: "Importar JSON" }] },
  { re: /\b(lixeira|exclu|apag|delet|restaur|recuper)/, text: "Itens excluídos vão para a Lixeira e podem ser restaurados por 30 dias. Abra pelo menu “Mais ações” ou pela paleta.", actions: [{ type: "command", command: "trash", label: "Abrir lixeira" }] },
  { re: /\b(arquiv)/, text: "Para arquivar o quadro use “Mais ações” → “Arquivar quadro”. Os arquivados ficam em “Quadros arquivados”, de onde dá para desarquivar." },
  { re: /\b(tema|escuro|claro|dark|light|modo noturno|cor)/, text: "O tema fica no seletor do topo (Claro, Escuro ou Automático) e também na paleta: digite “tema”. A escolha é salva na sua conta." },
  { re: /\b(etiqueta|label|tag)/, text: "Abra um cartão e use a área “Etiquetas”: clique para marcar ou crie uma nova com nome e cor. Para ver só uma etiqueta, use Filtros ou peça aqui “cartões com etiqueta Bug”." },
  { re: /\b(filtr|pesquis|busca)/, text: "Use o campo de busca acima das colunas (código, título ou descrição) e o botão Filtros (prioridade, etiqueta e prazo). Os filtros ficam na URL, então o link pode ser compartilhado." },
  { re: /\b(atalho|teclado|ctrl|tecla)/, text: "Atalhos: Ctrl+K abre a paleta de comandos; nela, ↑ ↓ navegam e Enter executa. Para mover cartões pelo teclado: foque a alça ⠿, Espaço para pegar, setas para mover, Espaço para soltar e Esc para cancelar.", actions: [{ type: "command", command: "shortcuts", label: "Ver todos os atalhos" }] },
  { re: /\b(foco|pomodoro|timer|cronometr|tempo)/, text: "O timer de foco fica no canto inferior direito: escolha o cartão, Pomodoro (15/25/45/50 min) ou cronômetro livre, e inicie. O tempo registrado é somado ao cartão e aparece no Analytics." },
  { re: /\b(mover|arrast|drag|reorden)/, text: "Arraste o cartão pela alça ⠿ ou use os botões ↑ ↓ e o seletor de coluna no rodapé do cartão. Pelo teclado: foque a alça, Espaço, setas e Espaço de novo." },
  { re: /\b(analytics|metrica|cycle|lead time|grafico|desempenho|produtividade)/, text: "A aba Analytics mostra concluídas e criadas por semana, Cycle Time e Lead Time médios, distribuição por coluna e prioridade e os minutos focados.", actions: [{ type: "setView", view: "analytics", label: "Abrir Analytics" }] },
  { re: /\b(subtarefa|checklist)/, text: "Abra o cartão e adicione itens em “Subtarefas”. O progresso (feitas/total) aparece no cartão." },
  { re: /\b(coluna|wip)/, text: "Para criar coluna use “+ Nova coluna” no fim do quadro ou a paleta. A engrenagem ⚙ da coluna permite renomear, mudar a categoria (A fazer, Em andamento, Concluído) e definir o limite WIP.", actions: [{ type: "command", command: "newColumn", label: "Criar coluna" }] },
  { re: /\b(quadro|board|favorit)/, text: "Crie quadros com “+ Quadro” (há modelos: Fluxo básico, Sprint e Estudos). A estrela ☆ favorita, e favoritos aparecem primeiro na lista de quadros." },
];

// ---------- detecção de intenção ----------
// "como" de instrução ("como exporto?"), mas não de situação ("como está o quadro?")
const HOWTO = /\bcomo\b(?!\s+(esta|estao|anda|andam|vai|vao|ficou|ficaram)\b)|\b(onde fica|onde encontro|onde acho|posso|consigo|ensina|explica|funciona|o que e|para que serve|da pra|tem como)\b/;

export function reply(snap: Snapshot, message: string, today = todayIso(), team: TeamInfo = {}): AssistantReply {
  const raw = message.trim();
  const m = fold(raw);
  if (!m) return help();
  const people = team.members ?? [];

  // 1) Código de cartão citado (ex.: APP-4)
  const codeMatch = m.match(new RegExp(`\\b${fold(snap.board.key)}\\s*-?\\s*(\\d+)\\b`));
  if (codeMatch) {
    const t = snap.tasks.find((x) => x.number === Number(codeMatch[1]));
    if (!t) return { intent: "task", text: `Não encontrei o cartão ${snap.board.key}-${codeMatch[1]} neste quadro (pode estar na lixeira).`, actions: [{ type: "command", command: "trash", label: "Abrir lixeira" }] };
    return describeTask(snap, t, today);
  }

  // 2) Criar cartão
  const create = raw.match(/^\s*(?:por favor\s+)?(?:criar|crie|cria|adicionar|adicione|adiciona|add|nova|novo|incluir|inclua)\s+(?:um\s+|uma\s+|o\s+|a\s+)?(?:novo\s+|nova\s+)?(?:cart[aã]o|tarefa|card|item)?\s*[:\-–—]?\s*["“']?(.*?)["”']?\s*$/i);
  if (create && /^(criar|crie|cria|adicionar|adicione|adiciona|add|nova|novo|incluir|inclua)\b/.test(m) && /(cartao|tarefa|card|item|:)/.test(m)) {
    return createTask(snap, create[1] ?? "");
  }

  if (/^(oi|ola|opa|bom dia|boa tarde|boa noite|e ai|eai|hey|hello|salve)\b/.test(m)) {
    return { intent: "greeting", text: `Olá! Eu sou o Assistente Pulse. Posso resumir o quadro “${snap.board.name}”, apontar o que está atrasado, sugerir a próxima tarefa, criar cartões e explicar como usar o app.`, actions: [], suggestions: STARTER_SUGGESTIONS };
  }
  if (/\b(obrigad|valeu|vlw|agradeco|show|perfeito)\b/.test(m)) {
    return { intent: "thanks", text: "Por nada! Se precisar, é só perguntar.", actions: [], suggestions: ["O que devo fazer agora?", "Resumo do quadro"] };
  }

  // 3) Perguntas de "como fazer" (guias)
  if (HOWTO.test(m) || /\b(ajuda|help|duvida|tutorial)\b/.test(m)) {
    const guide = GUIDES.find((g) => g.re.test(m));
    if (guide) return { intent: "guide", text: guide.text, actions: guide.actions ?? [] };
    if (/\b(ajuda|help|o que (voce|vc) (faz|sabe)|comandos|como funciona|duvida|tutorial)\b/.test(m)) return help();
  }

  // 3b) Equipe: meus cartões, cartões de alguém, quem está online
  if (team.meId && /\b(meus cartoes|minhas tarefas|meus cards|atribuid[oa]s? (a|pra|para) mim|meu trabalho|comigo|sou responsavel)\b/.test(m)) {
    const list = openTasks(snap).filter((t) => t.assigneeId === team.meId);
    return listReply(snap, "mine", `Você é responsável por ${plural(list.length, "cartão aberto", "cartões abertos")}:`, list, "Nenhum cartão aberto está com você. Peça “o que devo fazer agora?” para uma sugestão.", { filters: { assignee: team.meId }, label: "Filtrar meus cartões" });
  }
  if (people.length && /\b(quem (esta|ta) (online|aqui|no quadro)|online agora|quem e a equipe|membros|quem faz parte|minha equipe|o time)\b/.test(m)) {
    const on = people.filter((p) => p.online);
    const rows = people.map((p) => `• ${p.displayName}${p.title ? ` — ${p.title}` : ""}${p.roleLabel ? ` (${p.roleLabel})` : ""}${p.online ? " · online" : ""}`);
    return { intent: "team", text: `${plural(people.length, "pessoa", "pessoas")} na equipe, ${on.length} online agora:\n${rows.join("\n")}`, actions: [{ type: "command", command: "team", label: "Abrir equipe e acessos" }] };
  }
  const person = people.find((p) => p.userId !== team.meId && fold(p.displayName.split(" ")[0]).length >= 3 && new RegExp(`\\b${escapeRe(fold(p.displayName.split(" ")[0]))}\\b`).test(m));
  if (person && /\b(cartoes|tarefas|cards|trabalh|responsavel|atribu|com (a|o|ela|ele)|d[ao] )/.test(m)) {
    const list = openTasks(snap).filter((t) => t.assigneeId === person.userId);
    return listReply(snap, "person", `${person.displayName} está com ${plural(list.length, "cartão aberto", "cartões abertos")}:`, list, `${person.displayName} não tem cartões abertos.`, { filters: { assignee: person.userId }, label: `Filtrar ${person.displayName.split(" ")[0]}` });
  }

  // 4) Perguntas sobre os dados do quadro
  if (/\b(o que|qual|quais).*(devo|faco|fazer|priorizar|comecar|focar)|\b(proxim[ao]|sugest|sugira|recomend|priori[sz]|por onde comec|foco agora)/.test(m)) {
    return recommend(snap, today);
  }
  if (/\b(atrasad|vencid|passou do prazo|estourad)/.test(m)) {
    const list = openTasks(snap).filter((t) => t.dueDate && t.dueDate < today).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    return listReply(snap, "overdue", `${plural(list.length, "cartão atrasado", "cartões atrasados")}:`, list, "Nenhum cartão atrasado. Ótimo trabalho! 🎉", { filters: { dueFilter: "OVERDUE" }, label: "Filtrar atrasados" });
  }
  if (/\b(sem prazo|sem data)\b/.test(m)) {
    const list = openTasks(snap).filter((t) => !t.dueDate);
    return listReply(snap, "nodue", `${plural(list.length, "cartão aberto", "cartões abertos")} sem prazo:`, list, "Todos os cartões abertos têm prazo.", { filters: { dueFilter: "NO_DUE" }, label: "Filtrar sem prazo" });
  }
  if (/\b(hoje)\b/.test(m) && !/\b(semana)\b/.test(m)) {
    const list = openTasks(snap).filter((t) => t.dueDate === today);
    return listReply(snap, "today", `${plural(list.length, "cartão vence", "cartões vencem")} hoje:`, list, "Nada vence hoje.", { filters: { dueFilter: "TODAY" }, label: "Filtrar “vence hoje”" });
  }
  if (/\b(semana|proximos dias|7 dias|sete dias|amanha|essa semana|esta semana)\b/.test(m)) {
    const limit = /\bamanha\b/.test(m) ? addDays(today, 1) : addDays(today, 7);
    const list = openTasks(snap).filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= limit).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
    const when = /\bamanha\b/.test(m) ? "até amanhã" : "nos próximos 7 dias";
    return listReply(snap, "week", `${plural(list.length, "cartão vence", "cartões vencem")} ${when}:`, list, `Nenhum cartão vence ${when}.`, { filters: { dueFilter: "NEXT_7" }, label: "Filtrar próximos 7 dias" });
  }
  if (/\b(urgent|critic|importante|prioridade alta|alta prioridade|prioritari)/.test(m)) {
    const list = openTasks(snap).filter((t) => t.priority === "URGENT" || t.priority === "HIGH").sort((a, b) => (PRIO_WEIGHT[b.priority] ?? 0) - (PRIO_WEIGHT[a.priority] ?? 0));
    return listReply(snap, "priority", `${plural(list.length, "cartão aberto", "cartões abertos")} com prioridade urgente ou alta:`, list, "Nenhum cartão aberto com prioridade urgente ou alta.", { filters: { priority: "URGENT" }, label: "Filtrar urgentes" });
  }
  if (/\b(wip|limite|gargalo|sobrecarreg|lotad|congestion)/.test(m)) return wip(snap);
  if (/\b(subtarefa|checklist|pendencia)/.test(m)) {
    const list = openTasks(snap).filter((t) => t.subtasks.some((s) => !s.done));
    if (!list.length) return { intent: "subtasks", text: "Nenhuma subtarefa pendente nos cartões abertos.", actions: [] };
    const rows = list.slice(0, MAX_LIST).map((t) => line(snap, t, `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length} subtarefas`));
    return { intent: "subtasks", text: `${plural(list.length, "cartão tem", "cartões têm")} subtarefas pendentes:\n${rows.join("\n")}`, actions: list.slice(0, 3).map((t) => ({ type: "openTask", taskId: t.id, label: `Abrir ${taskCode(snap, t)}` })) };
  }
  if (/\b(concluid|finalizad|feit[oa]s?|pront[oa]s?|termin|entregue)/.test(m) && !/\b(como|devo)\b/.test(m)) {
    const list = snap.tasks.filter((t) => isDone(snap, t));
    return listReply(snap, "done", `${plural(list.length, "cartão concluído", "cartões concluídos")}:`, list, "Ainda não há cartões concluídos.");
  }
  if (/\b(em andamento|fazendo|andamento|doing|em progresso|trabalhando|ativo)/.test(m)) {
    const list = snap.tasks.filter((t) => columnOf(snap, t)?.category === "DOING");
    return listReply(snap, "doing", `${plural(list.length, "cartão em andamento", "cartões em andamento")}:`, list, "Nenhum cartão em andamento agora.");
  }
  if (/\b(quant[oa]s|total|numero de|contagem)\b/.test(m)) return counts(snap, today);
  if (/\b(resumo|resuma|status|situacao|visao geral|panorama|relatorio|como (esta|anda|vai)|andamento do quadro|overview)/.test(m)) return summary(snap, today);

  // 5) Busca explícita
  const search = m.match(/\b(?:buscar|busque|procurar|procure|encontrar|encontre|achar|ache|cade|onde esta|onde fica)\s+(?:o |a |os |as |um |uma |cartao |cartoes |tarefa |tarefas |sobre |de |por )*(.+)$/);
  if (search) return find(snap, search[1]);

  // 6) Nome de etiqueta ou de coluna citado
  const label = snap.labels.find((l) => fold(l.name).length >= 2 && new RegExp(`\\b${escapeRe(fold(l.name))}\\b`).test(m));
  if (label) {
    const list = snap.tasks.filter((t) => t.labels.some((l) => l.id === label.id));
    return listReply(snap, "label", `${plural(list.length, "cartão", "cartões")} com a etiqueta “${label.name}”:`, list, `Nenhum cartão com a etiqueta “${label.name}”.`, { filters: { labelId: label.id }, label: `Filtrar “${label.name}”` });
  }
  const column = snap.columns.find((c) => m.includes(fold(c.name)));
  if (column) {
    const list = snap.tasks.filter((t) => t.columnId === column.id);
    return listReply(snap, "column", `${plural(list.length, "cartão", "cartões")} em “${column.name}”${column.wipLimit ? ` (limite WIP ${column.wipLimit})` : ""}:`, list, `A coluna “${column.name}” está vazia.`);
  }

  // 7) Guia mesmo sem palavra de "como"
  const guide = GUIDES.find((g) => g.re.test(m));
  if (guide) return { intent: "guide", text: guide.text, actions: guide.actions ?? [] };

  // 8) Última tentativa: procurar as palavras nos títulos
  const found = searchTasks(snap, m);
  if (found.length) return listReply(snap, "search", "Não tenho certeza do que você quis dizer, mas encontrei estes cartões:", found, "");
  return { intent: "fallback", text: "Não entendi bem. Tente perguntar de outro jeito, por exemplo:", actions: [{ type: "command", command: "palette", label: "Abrir paleta de comandos" }], suggestions: STARTER_SUGGESTIONS };
}

function help(): AssistantReply {
  return {
    intent: "help",
    text: "Eu posso:\n• Resumir o quadro e contar cartões\n• Listar atrasados, os que vencem hoje ou na semana, urgentes e em andamento\n• Sugerir a próxima tarefa e iniciar um Pomodoro nela\n• Mostrar detalhes de um cartão (ex.: “APP-4”)\n• Criar cartões (ex.: “criar cartão Revisar contrato”)\n• Explicar como usar filtros, timer, backup, temas, atalhos e a segurança",
    actions: [{ type: "command", command: "shortcuts", label: "Ver atalhos" }],
    suggestions: STARTER_SUGGESTIONS,
  };
}

function describeTask(snap: Snapshot, t: Task, today: string): AssistantReply {
  const col = columnOf(snap, t);
  const parts = [`${taskCode(snap, t)} — ${t.title}`, `• Coluna: ${col?.name ?? "?"}`, `• Prioridade: ${PRIORITY_LABEL[t.priority] ?? t.priority}`];
  if (t.dueDate) {
    const d = daysBetween(today, t.dueDate);
    const rel = isDone(snap, t) ? "" : d < 0 ? ` (atrasado há ${plural(-d, "dia", "dias")})` : d === 0 ? " (hoje)" : ` (em ${plural(d, "dia", "dias")})`;
    parts.push(`• Prazo: ${ddmm(t.dueDate)}${rel}`);
  } else parts.push("• Sem prazo");
  if (t.subtasks.length) parts.push(`• Subtarefas: ${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}`);
  if (t.labels.length) parts.push(`• Etiquetas: ${t.labels.map((l) => l.name).join(", ")}`);
  if (t.focusedMinutes) parts.push(`• Tempo focado: ${t.focusedMinutes} min`);
  const actions: AssistantAction[] = [{ type: "openTask", taskId: t.id, label: `Abrir ${taskCode(snap, t)}` }];
  if (!isDone(snap, t)) actions.push({ type: "startFocus", taskId: t.id, label: "Pomodoro de 25 min" });
  return { intent: "task", text: parts.join("\n"), actions };
}

function createTask(snap: Snapshot, rawTitle: string): AssistantReply {
  let title = rawTitle.trim();
  let target = snap.columns.find((c) => c.category === "TODO") ?? snap.columns[0];
  // "... em Em revisão" / "... na coluna Backlog"
  for (const c of snap.columns) {
    const re = new RegExp(`\\s+(?:em|na|no|para|pra)\\s+(?:a\\s+|o\\s+)?(?:coluna\\s+)?${escapeRe(c.name)}\\s*$`, "i");
    if (re.test(title)) { target = c; title = title.replace(re, "").trim(); break; }
  }
  title = title.replace(/^["“']|["”']$/g, "").trim();
  if (!target) return { intent: "create", text: "Crie uma coluna antes de adicionar cartões.", actions: [{ type: "command", command: "newColumn", label: "Criar coluna" }] };
  if (!title) return { intent: "create", text: "Qual o título do cartão? Ex.: “criar cartão Revisar contrato na coluna Backlog”.", actions: [] };
  if (title.length > 200) title = title.slice(0, 200);
  return {
    intent: "create",
    text: `Posso criar o cartão “${title}” na coluna “${target.name}”. Confirma?`,
    actions: [{ type: "createTask", title, columnId: target.id, label: `Criar em ${target.name}` }],
  };
}

function recommend(snap: Snapshot, today: string): AssistantReply {
  const ranked = rankNext(snap, today);
  if (!ranked.length) return { intent: "next", text: "Não há cartões abertos. Que tal criar o próximo? Ex.: “criar cartão Planejar sprint”.", actions: [] };
  const top = ranked.slice(0, 3);
  const [first] = top;
  const lines = top.map((r, i) => `${i + 1}. ${taskCode(snap, r.task)} — ${r.task.title}${r.reasons.length ? ` (${r.reasons.join(", ")})` : ""}`);
  return {
    intent: "next",
    text: `Minha sugestão, em ordem:\n${lines.join("\n")}\nComece por ${taskCode(snap, first.task)}.`,
    actions: [
      { type: "startFocus", taskId: first.task.id, label: `Pomodoro em ${taskCode(snap, first.task)}` },
      { type: "openTask", taskId: first.task.id, label: `Abrir ${taskCode(snap, first.task)}` },
    ],
  };
}

function wip(snap: Snapshot): AssistantReply {
  const rows = snap.columns.map((c) => {
    const n = snap.tasks.filter((t) => t.columnId === c.id).length;
    const status = c.wipLimit === null ? "sem limite" : n > c.wipLimit ? `ACIMA do limite (${n}/${c.wipLimit})` : n === c.wipLimit ? `no limite (${n}/${c.wipLimit})` : `ok (${n}/${c.wipLimit})`;
    return { c, n, over: c.wipLimit !== null && n > c.wipLimit, text: `• ${c.name}: ${c.wipLimit === null ? `${n} cartões, ` : ""}${status}` };
  });
  const over = rows.filter((r) => r.over);
  const head = over.length
    ? `Atenção: ${over.map((r) => `“${r.c.name}”`).join(", ")} ${over.length === 1 ? "passou" : "passaram"} do limite WIP. Termine algo antes de puxar mais cartões.`
    : "Nenhuma coluna acima do limite WIP.";
  return { intent: "wip", text: `${head}\n${rows.map((r) => r.text).join("\n")}`, actions: [] };
}

function counts(snap: Snapshot, today: string): AssistantReply {
  const open = openTasks(snap);
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
  const perCol = snap.columns.map((c) => `• ${c.name}: ${snap.tasks.filter((t) => t.columnId === c.id).length}`).join("\n");
  return { intent: "count", text: `O quadro tem ${plural(snap.tasks.length, "cartão", "cartões")}: ${open.length} abertos (${overdue} atrasados) e ${snap.tasks.length - open.length} concluídos.\n${perCol}`, actions: [] };
}

function summary(snap: Snapshot, today: string): AssistantReply {
  const open = openTasks(snap);
  const done = snap.tasks.length - open.length;
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today);
  const dueToday = open.filter((t) => t.dueDate === today);
  const urgent = open.filter((t) => t.priority === "URGENT");
  const overWip = snap.columns.filter((c) => c.wipLimit !== null && snap.tasks.filter((t) => t.columnId === c.id).length > c.wipLimit);
  const pct = snap.tasks.length ? Math.round((done / snap.tasks.length) * 100) : 0;
  const lines = [
    `Resumo de “${snap.board.name}”:`,
    `• ${plural(snap.tasks.length, "cartão", "cartões")}, ${pct}% concluídos (${done}/${snap.tasks.length})`,
    `• ${plural(overdue.length, "atrasado", "atrasados")}${overdue.length ? `: ${overdue.slice(0, 3).map((t) => taskCode(snap, t)).join(", ")}` : ""}`,
    `• ${plural(dueToday.length, "vence", "vencem")} hoje${dueToday.length ? `: ${dueToday.slice(0, 3).map((t) => taskCode(snap, t)).join(", ")}` : ""}`,
    `• ${plural(urgent.length, "urgente aberto", "urgentes abertos")}`,
  ];
  if (overWip.length) lines.push(`• Limite WIP excedido em: ${overWip.map((c) => c.name).join(", ")}`);
  if (snap.activeFocus) {
    const t = snap.tasks.find((x) => x.id === snap.activeFocus!.taskId);
    if (t) lines.push(`• Sessão de foco ativa em ${taskCode(snap, t)}`);
  }
  const actions: AssistantAction[] = [];
  if (overdue.length) actions.push({ type: "setFilters", filters: { dueFilter: "OVERDUE" }, label: "Ver atrasados" });
  actions.push({ type: "setView", view: "analytics", label: "Abrir Analytics" });
  return { intent: "summary", text: lines.join("\n"), actions, suggestions: ["O que devo fazer agora?", "Como estão os limites WIP?"] };
}

function find(snap: Snapshot, query: string): AssistantReply {
  const q = query.replace(/[?!.]+$/, "").trim();
  const list = searchTasks(snap, q);
  return listReply(snap, "search", `Encontrei ${plural(list.length, "cartão", "cartões")} para “${q}”:`, list, `Nenhum cartão encontrado para “${q}”.`, list.length ? { filters: { query: q }, label: `Filtrar “${q}”` } : undefined);
}

const STOP = new Set(["para", "com", "sem", "uma", "umas", "uns", "das", "dos", "que", "qual", "quais", "esta", "isso", "esse", "essa", "tem", "meu", "minha", "sobre", "cartao", "cartoes", "tarefa", "tarefas", "quadro"]);
function searchTasks(snap: Snapshot, foldedQuery: string): Task[] {
  const terms = fold(foldedQuery).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w));
  if (!terms.length) return [];
  return snap.tasks
    .map((t) => {
      const hay = fold(`${t.title} ${t.descriptionMd} ${t.labels.map((l) => l.name).join(" ")}`);
      return { t, hits: terms.filter((w) => hay.includes(w)).length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.t.number - b.t.number)
    .map((x) => x.t);
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
