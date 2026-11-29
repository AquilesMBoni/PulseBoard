# PulseBoard v3: correções da revisão do v2

## Corrigido
- **Controle de versão no cliente:** `PATCH /tasks/{id}` e `POST /tasks/{id}/move` aceitam `version`; versão desatualizada responde **409** (ProblemDetail). O front envia a versão, atualiza o cache após mover e avisa por `aria-live` quando há conflito.
- **Cycle Time:** mover TODO -> DONE direto agora preenche `startedAt`.
- **Lixeira:** job `TrashPurgeJob` apaga cartões e colunas excluídos há mais de 30 dias (`app.trash.retention-days`).

## Novos endpoints
| Endpoint | Para quê |
|---|---|
| `GET /tasks/{id}` | cartão individual |
| `GET /boards/{id}/activity?before=&limit=` | feed do quadro com cursor |
| `GET /tasks/{id}/focus-sessions` | histórico de foco do cartão |
| `GET /boards?archived=true` | quadros arquivados |
| `PATCH /boards/{id}` | renomear, favoritar, arquivar |
| `GET /board-templates` | templates disponíveis |
| `GET/PATCH /users/me` | perfil, fuso (IANA) e tema (LIGHT/DARK/AUTO) |

## Corrigido a partir dos testes
- **`version` na resposta:** mover/editar devolvia a versão *antes* do flush; o front guardaria a antiga e geraria 409 falso no movimento seguinte. Agora `saveAndFlush`.
- **Criação idempotente:** repetir o POST com o mesmo `id` dava 500; agora devolve o cartão existente (409 se o id pertencer a outro quadro).
- **Testes do front:** o ajuste de URL relativa precisa vir depois do `server.listen()` do MSW (ele troca o `fetch` global).

## Analytics, subtarefas, etiquetas
- **Analytics por período:** `GET /boards/{id}/analytics?from=2026-01-01&to=2026-01-31` (datas no fuso do usuário). O período filtra *concluídas*, Cycle/Lead Time e foco; total, atrasadas, por coluna e por prioridade seguem mostrando o estado atual. `from > to` responde 400.
- **Série semanal** (`weekly`): por semana (começa na segunda) concluídas, criadas, Cycle médio e minutos focados. Sem período, as últimas 8 semanas; no máximo 53.
- **Reordenar subtarefas:** `POST /subtasks/{id}/move {position}` renumera a lista inteira (antes, `PATCH position` podia gerar posições duplicadas; ele agora usa a mesma regra).
- **`PATCH /labels/{id}`** (nome e cor).

## Front-end usando os endpoints novos
- **Quadros:** ★ favoritar (otimista, com rollback), favoritos primeiro no seletor, **Arquivar quadro** (confirmação; exige ao menos um quadro ativo) e **Arquivados** (desarquivar).
- **Atividade:** feed do quadro com "Carregar mais" (cursor).
- **`users/me`:** o tema escolhido é salvo na conta e aplicado no login em qualquer dispositivo; o nome aparece no cabeçalho; o Analytics mostra o fuso usado nas semanas.
- **Analytics:** seletor de período (8 semanas, 30 e 90 dias, datas livres) e gráfico semanal com tabela de dados alternativa.

## Front-end reestruturado
- **Visão e filtros na URL:** `?view=list&q=login&prio=HIGH&label=...&due=OVERDUE` (`useBoardUrlState`). Link compartilhável, Voltar/Avançar funcionam, digitação com debounce de 300 ms.
- **`page.tsx`: 810 -> ~480 linhas.** Extraídos: `BoardCanvas`, `BoardColumn`, `CardView`, `EditColumnModal`.
- **Drag & drop com dnd-kit** (cartões e colunas): mouse, toque (atraso de 220 ms para não bloquear a rolagem) e teclado (alça ⠿, Espaço/Enter pega, setas movem, Esc cancela), com anúncios em pt-BR. Os botões ↑ ↓ ← → e o seletor "mover para" continuam (WCAG 2.5.7). Regra de vizinhos em `features/board/dnd.ts`, com testes.

## Ainda pendente
- Interface ainda sem: renomear quadro (o `PATCH` aceita `name`), editar etiqueta e reordenar subtarefa por botões/arrasto (o endpoint existe).
- Rode `npm install` (novas dependências: @dnd-kit/core, sortable e utilities).
- **Nada foi compilado aqui:** rode o back-end e o front-end e envie qualquer erro.

## Testes automatizados (adicionados)
- **Back-end** `PulseBoardApiTest` (inclui quadros, perfil, etiquetas, subtarefas, analytics e feed): SQLite em arquivo temporário. Cobre registro/login, 400 (não 401) na senha curta, 401 sem token, isolamento 404 entre usuários, criação idempotente, 409 por `version`, `startedAt` ao pular DOING, lixeira e `TrashPurgeJob`. Rodar: `mvn test` (no IntelliJ: botão verde na classe).
- **Front-end (Vitest + MSW)**: `applyMove` e o hook `useMoveTask` (otimista, rollback em 500, 409, `aria-live`/`role=alert`). Rodar: `npm install` e `npm test`.
- **E2E (Playwright + axe)**: WCAG 2.2 AA no login e no quadro (sistema claro e escuro), mover por botão com anúncio e rollback com falha simulada. Rodar com a API no ar: `npx playwright install chromium` e `npm run e2e`.
- CI no GitHub Actions (`.github/workflows/ci.yml`) para back-end e testes unitários do front.
