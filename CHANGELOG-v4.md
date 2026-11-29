# PulseBoard v4: visual "Soft Clay", assistente, paleta ampliada e segurança com hash

## Visual: Neumorfismo + Claymorphism ("Soft Clay")
- **Estrutura neumórfica:** barras, trilhos das colunas, campos e abas usam a mesma cor do fundo, com relevo só por sombra (em alto ou afundado). Botões "afundam" ao clicar.
- **Objetos de argila:** cartões, chips, pílulas de prioridade, botões principais e balões do chat têm volume de "massinha" (sombra macia por fora, brilho interno em cima, sombra interna embaixo), cantos bem arredondados e uma leve animação elástica ao aparecer.
- **Cores por categoria:** cada coluna ganha um trilho em tom pastel (A fazer = azul, Em andamento = lilás, Concluído = menta) e uma "bolinha" de argila no título.
- **Tipografia:** Nunito (arredondada) nos títulos; Geist no texto e Geist Mono nos códigos.
- **Login redesenhado:** cena ilustrada em argila, alternância Entrar/Criar conta, botão mostrar/ocultar senha, aviso de Caps Lock e medidor de força da senha.
- **Temas claro e escuro** refeitos com os mesmos tokens; suporte a `prefers-contrast: more` (as sombras viram bordas nítidas).
- Acessibilidade preservada: contraste de texto ≥ 4,5:1 e de bordas/anel de foco ≥ 3:1 conferidos nos dois temas; auditoria axe (WCAG 2.2 AA) sem violações no login, no quadro claro e escuro, na paleta e no assistente.

## Melhorias encontradas na revisão
- **Dois sistemas de tokens em conflito:** `globals.css` redefinia cores que `tokens.css` sobrescrevia. Agora há uma única fonte (`tokens.css`), e `globals.css` só tem base e componentes.
- **"Adicionar" estourava a largura da coluna:** virou um botão redondo com nome acessível completo ("Adicionar cartão em Backlog").
- **Título do quadro cortado e "+ Quadro" quebrando linha** na barra superior; layout refeito, inclusive no celular.
- **Mensagens de erro do servidor sumiam** ("E-mail já cadastrado" aparecia como "Conflict"): `ResponseStatusException` agora vira Problem Details com o texto.
- **Busca sensível a acento:** "calendario" e "revisao" não achavam nada. Paleta, filtros do assistente e busca agora ignoram acentos.
- **Calendário:** título "Novembro De 2026" → "Novembro de 2026"; lista "Sem prazo" não transborda mais.
- **Gráficos do Analytics** ficavam gigantes em telas largas; agora têm altura máxima e barras arredondadas.
- **Importar JSON num quadro sem colunas** dava erro 500; agora responde 400 com explicação. Datas inválidas no backup são ignoradas.
- **Campo de arquivo sem rótulo** (falha do axe) corrigido.
- **Versão exibida** estava fixa em "v2.0"; agora vem de `lib/version.ts`.
- O zip trazia `.next/`, `target/`, `node_modules/` e um `data/pulseboard.db` com dados; adicionado `.gitignore`.

## Paleta de comandos (Ctrl + K)
- De 8 para mais de 35 comandos, **agrupados** (Assistente, Cartões, Foco, Visualização, Filtros, Quadro, Dados, Aparência, Conta) e com ícones.
- Busca **sem acento**, por **várias palavras** e por **sinônimos** ("dark", "vencidos", "backup"…), com **Recentes** no topo.
- Novos: filtros rápidos (atrasados, hoje, 7 dias, sem prazo, urgente, alta, por etiqueta, limpar), Pomodoro no cartão sugerido / encerrar foco, favoritar, trocar de quadro, atividade, arquivados, arquivar, importar JSON, temas, alterar senha, atalhos, sair e abrir o assistente.
- **Ações com o texto digitado:** "Criar cartão “…”", "Filtrar por “…”" e "Perguntar ao assistente: “…”".
- Navegação com ↑ ↓, PageUp/PageDown, Ctrl+Home/End; o foco volta para onde estava ao fechar.

## Assistente Pulse (chatbot)
- Painel flutuante (botão no canto inferior esquerdo), não modal, acessível (`role="log"`, Esc fecha e devolve o foco).
- **Motor local em TypeScript** (`features/assistant/engine.ts`): funciona offline e os dados não saem do navegador. Entende português com ou sem acento:
  resumo do quadro, contagens, atrasados, vence hoje/amanhã/semana, urgentes, em andamento, concluídos, sem prazo, subtarefas pendentes, limites WIP, detalhes de um cartão ("APP-4"), busca, etiquetas e colunas citadas, e "o que devo fazer agora?" (ranking por atraso, prazo, prioridade e o que já foi começado).
- **Responde com ações clicáveis:** abrir cartão, aplicar filtro, trocar de visão, iniciar Pomodoro, criar cartão (sempre com confirmação) e abrir telas (lixeira, exportar, alterar senha…).
- **Guias de uso:** filtros, timer, backup, lixeira, temas, etiquetas, atalhos, colunas/WIP, Analytics e segurança.
- **IA externa opcional:** com `ANTHROPIC_API_KEY` no servidor, as respostas vêm de um LLM (a chave nunca vai para o navegador; o contexto enviado é só um resumo do quadro, com limite de 30 perguntas a cada 10 min por usuário). Sem a chave, nada muda.

## Segurança com hash
| O quê | Antes (v3) | Agora (v4) |
|---|---|---|
| Hash de senha | BCrypt custo 10 | **Argon2id** (19 MiB, 2 iterações, sal de 16 bytes) via `DelegatingPasswordEncoder` |
| Contas antigas | — | BCrypt continua aceito e é **refeito em Argon2id no próximo login** |
| Tokens de sessão no banco | SHA-256 simples | **HMAC-SHA256 com chave do servidor** (sessões antigas continuam válidas) |
| Roubo de cookie de sessão | não detectado | **Detecção de reuso**: token já trocado apresentado de novo derruba todas as sessões |
| Força bruta no login | sem limite | **5 erros → bloqueio** de 1 min que dobra até 15 min (`429` + `Retry-After`) |
| Descobrir e-mails cadastrados | e-mail inexistente respondia mais rápido | mesmo trabalho de hash e mesma mensagem nos dois casos |
| Política de senha | 8 a 72 caracteres | 8 a 128, recusa senhas muito comuns, repetitivas ou com o e-mail (NIST 800-63B) |
| Troca de senha | inexistente | `POST /users/me/password`: confere a atual, grava em Argon2id e encerra as outras sessões |
| Backup JSON | sem verificação | **assinado com HMAC-SHA256**; arquivo alterado é recusado; backup antigo é aceito e sinalizado |
| Cabeçalhos HTTP | padrão | CSP, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` no Next; `Secure` no cookie com `SECURE_COOKIE=true` |

Cada finalidade usa uma subchave própria derivada do segredo mestre (`HASH_SECRET`), e as comparações de assinatura são em tempo constante.

## Novos endpoints
| Endpoint | Para quê |
|---|---|
| `POST /users/me/password` | trocar a senha |
| `GET /assistant/status` | informa se há LLM configurado |
| `POST /assistant/chat` | pergunta ao LLM (opcional) |

## Testes
- Back-end: 18 → **31** testes (novos: Argon2id e migração de BCrypt, senha comum, bloqueio 429, anti-enumeração, reuso de refresh token, troca de senha, backup assinado/adulterado, assistente; e testes unitários puros de HMAC, limitador, política de senha e contexto do LLM).
- Front-end: 22 → **36** testes (motor do assistente, busca da paleta, força de senha).
- E2E: **+2** (paleta aplica tema e passa no axe; assistente responde e passa no axe).
