<div align="center">

# PulseBoard

**Clarity for everything in motion.**
Um quadro Kanban full-stack **para desktop** com foco em arquitetura cliente-servidor, API REST documentada, segurança e acessibilidade (WCAG 2.2 AA).
Visual **"Soft Clay"** (neumorfismo + claymorphism), **trabalho em equipe** (membros, papéis, pastas, chat e notificações), **Assistente Pulse** (chatbot), segurança com **hash** (Argon2id e HMAC-SHA256) e implantação com **Docker, Kubernetes e Electron**.

![Java 21](https://img.shields.io/badge/Java-21-007396?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.3-6DB33F?logo=springboot&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?logo=sqlite&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-multi--stage-2496ED?logo=docker&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Kubernetes-Kustomize-326CE5?logo=kubernetes&logoColor=white)
![WCAG](https://img.shields.io/badge/WCAG-2.2_AA-4F46E5)
![Argon2id](https://img.shields.io/badge/senhas-Argon2id-5B4BD5)
![Versão](https://img.shields.io/badge/vers%C3%A3o-4.2-7C6CF2)

<!-- Adicione aqui uma captura principal ou um GIF de demonstração (recomendado: 1280x720) -->
![Visão geral do PulseBoard](docs/screenshots/02-kanban-claro.png)

</div>

---

## Sumário

1. [Visão geral](#visão-geral)
2. [Capturas de tela](#capturas-de-tela)
3. [Funcionalidades](#funcionalidades)
4. [Stack](#stack)
5. [Arquitetura e decisões técnicas](#arquitetura-e-decisões-técnicas)
6. [Modelo de dados](#modelo-de-dados)
7. [API REST](#api-rest)
8. [Acessibilidade](#acessibilidade)
9. [Design system](#design-system)
10. [Como executar](#como-executar)
11. [Aplicativo desktop (Electron)](#aplicativo-desktop-electron)
12. [Docker e Kubernetes](#docker-e-kubernetes)
13. [Testes](#testes)
14. [Estrutura do projeto](#estrutura-do-projeto)
15. [Segurança](#segurança)
16. [Solução de problemas](#solução-de-problemas)
17. [Limitações e roadmap](#limitações-e-roadmap)
18. [Licença e autoria](#licença-e-autoria)

---

## Visão geral

O PulseBoard nasceu como uma aplicação front-end local (JavaScript puro, LocalStorage). A versão 2 o transforma em um sistema **cliente-servidor completo**: múltiplos quadros por usuário, colunas customizáveis com limite WIP, cartões ricos, histórico de atividades, timer de foco, três visualizações dos mesmos dados e métricas de fluxo.

> **Escopo: desktop.** Desde a v4.2 o PulseBoard é assumidamente uma ferramenta de desktop (largura mínima de 1024px), entregue no navegador **ou** como aplicativo nativo em Electron. O layout em uma coluna para celular foi removido: ele dividia a atenção do código e nunca seria a forma confortável de usar um quadro Kanban com arrasto, várias colunas e chat lado a lado.

Os objetivos do projeto, como peça de portfólio, são demonstrar:

- **modelagem relacional** e migrações versionadas (SQLite + Flyway);
- uma **API REST** consistente, documentada com OpenAPI/Swagger, com autenticação JWT e isolamento por usuário;
- uma interface **otimista e acessível**, que responde na hora e reverte com aviso em caso de erro;
- **qualidade verificável**: testes de integração, de componentes e de ponta a ponta com auditoria automática de acessibilidade.

**Novidades da v4.2** (detalhes em [`CHANGELOG-v4.2.md`](CHANGELOG-v4.2.md)): **pastas** para organizar os quadros — uma pasta pessoal com o nome de cada pessoa e pastas de projeto coloridas, no estilo do ClickUp; **aplicativo desktop em Electron**, com servidor embutido e processo de renderização sem acesso ao Node; **Docker** (imagens multi-stage) e **Kubernetes** (Kustomize com overlays de dev e produção), além de `Makefile` e CI; escopo oficialmente só desktop; e três correções visuais: área segura da barra lateral, desfoque de fundo no cabeçalho fixo e a ordem dos botões flutuantes.

**Novidades da v4.1** (detalhes em [`CHANGELOG-v4.1.md`](CHANGELOG-v4.1.md)): **quadros compartilhados por equipes**, com papéis (Proprietário, Administrador, Membro, Observador) e cargos, controle de acesso pelo administrador, quem está online, chat com menções, central de notificações e responsável por cartão; **barra lateral** com foto de perfil; rolagem lateral das colunas com setas e névoa; e correções de isolamento de dados entre contas.

**Novidades da v4** (detalhes em [`CHANGELOG-v4.md`](CHANGELOG-v4.md)): interface redesenhada em neumorfismo + claymorphism, paleta de comandos com mais de 35 ações, o chatbot **Assistente Pulse** e uma camada de segurança baseada em hash (Argon2id para senhas, HMAC-SHA256 para sessões e backups, limite de tentativas de login e detecção de roubo de sessão).

## Capturas de tela

> Capturas com os dados do modo Demo. Para trocar alguma, salve a nova imagem em `docs/screenshots` **com o mesmo nome**. A do Swagger continua como espaço reservado.

| | |
|:--|:--|
| ![Login](docs/screenshots/01-login.png)<br/>**Login** | ![Kanban claro](docs/screenshots/02-kanban-claro.png)<br/>**Kanban, tema claro** |
| ![Kanban escuro](docs/screenshots/03-kanban-escuro.png)<br/>**Kanban, tema escuro** | ![Detalhe do cartão](docs/screenshots/04-detalhe-cartao.png)<br/>**Detalhe do cartão (drawer)** |
| ![Lista](docs/screenshots/05-lista.png)<br/>**Visão em lista** | ![Calendário](docs/screenshots/06-calendario.png)<br/>**Visão de calendário** |
| ![Analytics](docs/screenshots/07-analytics.png)<br/>**Analytics e série semanal** | ![Paleta de comandos](docs/screenshots/08-paleta-comandos.png)<br/>**Paleta de comandos (Ctrl+K)** |
| ![Timer de foco](docs/screenshots/09-timer-foco.png)<br/>**Dock do timer de foco** | ![Filtros](docs/screenshots/10-filtros.png)<br/>**Filtros em chips** |
| ![Pastas](docs/screenshots/11-pastas.png)<br/>**Pastas de quadros (v4.2)** | ![Assistente](docs/screenshots/13-assistente.png)<br/>**Assistente Pulse (chatbot)** |
| ![Equipe](docs/screenshots/14-equipe.png)<br/>**Equipe e acessos** | ![Chat](docs/screenshots/15-chat-equipe.png)<br/>**Chat da equipe com @menções** |
| ![Notificações](docs/screenshots/16-notificacoes.png)<br/>**Notificações** | ![Rolagem](docs/screenshots/17-rolagem-colunas.png)<br/>**Setas e névoa nas colunas** |
| ![Barra lateral](docs/screenshots/18-sidebar.png)<br/>**Barra lateral com pastas e área segura** | ![Electron](docs/screenshots/19-desktop-electron.png)<br/>**Aplicativo desktop (Electron)** |
| ![Swagger](docs/screenshots/12-swagger.png)<br/>**Swagger / OpenAPI** | |

<!-- Dica: para um GIF de demonstração (arrastar um cartão, abrir a paleta, iniciar o foco), salve em docs/screenshots/demo.gif e adicione: ![Demonstração](docs/screenshots/demo.gif) -->

## Funcionalidades

### Organização e desktop (v4.2)
- **Pastas de quadros:** cada pessoa ganha, no cadastro, uma **pasta pessoal com o próprio nome** (não pode ser excluída nem renomeada para vazio) e pode criar **pastas de projeto** coloridas, até 60. A barra lateral vira uma árvore com contagem por pasta, estado de aberta/fechada guardado por usuário e abertura automática da pasta do quadro atual.
- **Mover quadros entre pastas** por três caminhos: a janela *Organizar pastas* (criar, renomear, trocar a cor, excluir e um seletor por quadro), a paleta de comandos (grupo **Pastas**: “Mover este quadro para *X*”, “Tirar este quadro da pasta”) e o menu da barra lateral. Excluir uma pasta **não apaga quadro nenhum**: eles caem em “Sem pasta”.
- **Pasta é pessoal:** cada membro organiza o mesmo quadro compartilhado do jeito dele, como o favorito. Ninguém vê as pastas de ninguém.
- **Aplicativo desktop em Electron:** janela nativa com servidor Next embutido, persistência de tamanho/posição, menu em português e atalhos de zoom e tela cheia. Detalhes em [Aplicativo desktop](#aplicativo-desktop-electron).
- **Implantação:** imagens Docker multi-stage para a API e o front, `docker compose` para subir tudo com um comando, manifestos Kubernetes com Kustomize (overlays `dev` e `prod`), `Makefile` e pipeline de CI. Detalhes em [Docker e Kubernetes](#docker-e-kubernetes).

### Equipe (v4.1)
- **Quadros compartilhados:** cada quadro tem membros. Na barra lateral, “Meus quadros” e “Compartilhados comigo”.
- **Papéis (acesso) e cargos:** *Proprietário* (controle total, único que gerencia administradores), *Administrador* (membros, colunas, importação), *Membro* (cria, edita, move e atribui cartões) e *Observador* (vê, exporta CSV e conversa). O cargo é um texto livre (“Designer de Produto”).
- **Controle de acesso:** o administrador adiciona pessoas por e-mail, muda papéis e cargos e remove membros. E-mails sem conta viram **convite pendente**, aceito automaticamente no cadastro. Quem não é membro recebe `404` (o quadro “não existe” para ela).
- **Quem está online:** presença em tempo quase real (batimento a cada 15 s), avatares no topo e na barra lateral.
- **Chat da equipe** por quadro, com **@menções** (autocompletar) que geram notificação.
- **Notificações:** menção, cartão atribuído, cartão seu concluído, entrada no quadro, mudança de papel, remoção e convite aceito.
- **Responsável pelo cartão** (com avatar no cartão), filtro “Meus cartões” e perguntas ao assistente (“quais são meus cartões?”, “quem está online?”).
- **Barra lateral** com foto de perfil (recortada e reduzida no navegador), nome do cadastro, cargo e papel; recolhível, com a navegação rolando dentro da própria área segura.
- **Colunas além da tela:** setas laterais, contador “Colunas 1–4 de 6” e uma faixa de névoa nas bordas (área segura onde o foco do teclado nunca fica escondido).

### Quadros e fluxo
- Vários quadros por usuário: criar, **favoritar**, **arquivar** e desarquivar. Cada quadro tem uma sigla (`key`) que forma o código dos cartões (`PB-1`).
- **Templates** prontos: *Fluxo básico*, *Sprint Dev* e *Estudos*.
- Colunas customizáveis: criar, renomear, reordenar, excluir e restaurar, com **limite WIP** e categoria (`TODO`, `DOING`, `DONE`). Ao exceder o limite, aparece um aviso com texto, sem pintar a coluna inteira.
- **Arrastar e soltar** de cartões e colunas (mouse, toque e teclado) com **alternativas sem arrasto**: botões ↑ ↓ ← →, seletor de coluna de destino e atalhos.

### Cartões
- Código sequencial por quadro, título, descrição em **Markdown** (renderizada de forma segura), prioridade, **etiquetas** coloridas (10 famílias), prazo e estimativa.
- **Subtarefas** com barra de progresso (`concluídas/total`) e reordenação.
- **Histórico de atividades** do cartão e feed do quadro (criação, edição, movimentos, exclusão, restauração).
- **Lixeira** com restauração; itens com mais de 30 dias são removidos por um job diário.

### Produtividade
- **Timer de foco** (Pomodoro de 15/25/45/50 min ou cronômetro livre) vinculado a um cartão, com tempo real registrado e somado por cartão.
- Visualizações **Quadro**, **Lista**, **Calendário** e **Analytics**, alternadas por abas, com o estado na URL.
- **Busca e filtros** combinados (texto/código, etiqueta, prioridade, prazo), exibidos como chips removíveis e compartilháveis por link.
- **Paleta de comandos** (`Ctrl + K`) com mais de 35 ações agrupadas, busca sem acento e por sinônimos, recentes no topo e ações com o texto digitado (criar cartão, filtrar, perguntar ao assistente).
- **Assistente Pulse** (chatbot): resume o quadro, lista atrasados/urgentes/da semana, sugere a próxima tarefa e inicia um Pomodoro nela, cria cartões (com confirmação) e ensina a usar o app. Roda **localmente no navegador**; com `ANTHROPIC_API_KEY` no servidor, pode usar um LLM.
- **Analytics**: concluídas e criadas por semana, Cycle Time e Lead Time médios, distribuição por coluna e prioridade, minutos focados e filtro por período.

### Segurança, resiliência e portabilidade
- Autenticação **JWT** (token de acesso curto + *refresh token* em cookie `httpOnly`), com cada usuário acessando só os próprios dados.
- Senhas com **Argon2id** (migração automática de BCrypt), *refresh tokens* guardados como **HMAC-SHA256**, **bloqueio após 5 tentativas** de login, **detecção de reuso** de sessão e **troca de senha**.
- **Backup JSON assinado** (HMAC-SHA256): arquivo alterado é recusado na importação.
- **Exportar** o quadro em JSON (backup completo) e em CSV (relatório); **importar** JSON.
- **Controle de concorrência otimista**: edição sobre dado desatualizado responde `409 Conflict`.
- **Optimistic UI**: movimentos e criações respondem instantaneamente e revertem com aviso acessível se a API falhar.
- Três temas: **Claro**, **Escuro** e **Automático** (segue o sistema), salvos também na conta do usuário.

## Stack

| Camada | Tecnologias |
|---|---|
| **Front-end** | Next.js 15 (App Router), React 19, TypeScript, TanStack Query, dnd-kit, CSS com *design tokens* (CSS variables), Geist e Nunito (`next/font`) |
| **Back-end** | Java 21, Spring Boot 3.3 (Web, Data JPA, Security, Validation), JWT (jjwt), Argon2id (Bouncy Castle), springdoc-openapi |
| **Banco de dados** | SQLite (modo WAL) com migrações Flyway |
| **Desktop** | Electron 33 (`contextIsolation`, `sandbox`, sem Node no renderizador) + electron-builder (AppImage, .deb, NSIS, .dmg) |
| **Implantação** | Docker (multi-stage, usuário sem privilégios), Docker Compose, Kubernetes com Kustomize (`base` + overlays `dev`/`prod`), `Makefile` |
| **Testes** | JUnit 5 + MockMvc (SQLite real), Vitest + Testing Library + MSW, Playwright + axe-core |
| **CI** | GitHub Actions (back-end, front-end, build das imagens e validação dos manifestos) |

## Arquitetura e decisões técnicas

```mermaid
flowchart LR
  subgraph Navegador
    UI[Next.js<br/>React + TanStack Query]
  end
  subgraph Servidor Next
    P[Proxy /api/* <br/>rewrites]
  end
  subgraph API
    C[Controllers REST] --> S[Regras de negócio] --> R[Repositories JPA]
  end
  DB[(SQLite<br/>WAL + Flyway)]
  UI -- "fetch + cookie httpOnly" --> P --> C
  R --> DB
```

O back-end é um **monólito modular** organizado por funcionalidade (`auth`, `board`, `task`, `focus`, `common`), com camadas controller → repository. Não há hexagonal, CQRS ou mapeadores automáticos: a intenção é manter o código simples e testável.

| Decisão | Motivo |
|---|---|
| **Fractional indexing** (chaves de texto em base 62) para a ordem de cartões e colunas | Mover um item atualiza **uma linha**, sem renumerar a coluna. O cliente informa os vizinhos (`afterId`/`beforeId`) e o servidor calcula a posição. |
| **SQLite** com `WAL`, `busy_timeout`, `foreign_keys=on` e transação `IMMEDIATE` | Portabilidade e execução local simples, tratando o escritor único do SQLite. |
| `ddl-auto: none` + **Flyway** | O schema é versionado; o Hibernate não o altera. |
| **IDs UUID gerados no cliente** | Criação idempotente (repetir o POST não duplica) e cartão otimista com o mesmo identificador final. |
| **`@Version` + campo `version` no cliente** | Evita sobrescrever edições feitas em outro lugar (`409`). A resposta já traz a versão nova (`saveAndFlush`). |
| **Recurso de outro usuário responde `404`** | Não revela a existência de dados alheios. |
| **Proxy do Next (`rewrites`) para `/api`** | Mesmo domínio: sem CORS e pronto para cookies `httpOnly`. |
| **Estado de visão e filtros na URL** | Links compartilháveis e botão Voltar funcionando. |
| **`started_at`/`completed_at` definidos pela categoria da coluna** | Cycle Time confiável mesmo com colunas livres; pular `DOING` também inicia o cartão. |
| **Pasta no vínculo (`board_member`), não no quadro** | O mesmo quadro compartilhado pode estar na pasta "Clientes" para um membro e em "Urgente" para outro, sem um pisar no outro. |
| **`backdrop-filter` no próprio elemento fixo** | Um elemento que cria contexto de empilhamento vira *backdrop root*: um filho com `backdrop-filter` não teria o que desfocar. Por isso o desfoque do cabeçalho está no `.board-header`, não em um `::before`. |
| **Electron com servidor Next embutido** (`fork` + `ELECTRON_RUN_AS_NODE`) | Reaproveita exatamente o mesmo build de produção, sem duplicar código nem expor Node ao renderizador. |
| **SQLite com `strategy: Recreate` e 1 réplica no Kubernetes** | O SQLite tem um único escritor e o volume é `ReadWriteOnce`: rolling update com duas réplicas corromperia o arquivo. O front, sem estado, roda com 2–3 réplicas. |

### Fluxo do Optimistic UI

```mermaid
sequenceDiagram
  participant U as Usuário
  participant C as Cache (TanStack Query)
  participant A as API
  U->>C: move o cartão
  C-->>U: atualiza a tela na hora + aria-live (status)
  C->>A: POST /tasks/{id}/move (com version)
  alt sucesso
    A-->>C: posição e version canônicas
  else erro (ex.: 500 ou 409)
    A-->>C: falha
    C-->>U: reverte + role=alert + foco devolvido ao cartão
  end
```

## Modelo de dados

```mermaid
erDiagram
  APP_USER ||--o{ BOARD : possui
  BOARD ||--o{ BOARD_COLUMN : tem
  BOARD ||--o{ TASK : contem
  BOARD ||--o{ LABEL : define
  BOARD_COLUMN ||--o{ TASK : agrupa
  TASK ||--o{ SUBTASK : tem
  TASK }o--o{ LABEL : "TASK_LABEL"
  TASK ||--o{ FOCUS_SESSION : registra
  BOARD ||--o{ ACTIVITY_LOG : audita
  APP_USER ||--o{ FOCUS_SESSION : inicia
  BOARD ||--o{ BOARD_MEMBER : "equipe (papel, cargo)"
  APP_USER ||--o{ BOARD_MEMBER : participa
  BOARD ||--o{ BOARD_INVITE : convida
  BOARD ||--o{ BOARD_MESSAGE : chat
  APP_USER ||--o{ NOTIFICATION : recebe
  APP_USER ||--o{ FOLDER : organiza
  FOLDER ||--o{ BOARD_MEMBER : "arquiva o quadro"
```

Migrações em `backend/src/main/resources/db/migration` (`V1__init.sql`, `V2__refresh_tokens.sql`, `V3__teams.sql`, `V4__folders.sql`). A V3 cria a equipe de cada quadro existente com o dono como Proprietário e a V4 cria a pasta pessoal de cada usuário já cadastrado, com o nome dele, e guarda nela os quadros de que ele é Proprietário — então nada se perde na atualização. O banco garante, por índices parciais, **no máximo uma sessão de foco ativa por usuário** e **uma única pasta pessoal por usuário**, além da unicidade do número do cartão por quadro. A pasta fica em `board_member.folder_id` (e não em `board`) justamente porque é uma escolha de cada membro, como o favorito.

## API REST

Prefixo `/api/v1`. Documentação interativa em **http://localhost:8080/swagger-ui.html** (OpenAPI em `/v3/api-docs`). Erros seguem o formato *Problem Details* (RFC 7807).

| Grupo | Endpoints |
|---|---|
| **Auth** | `POST /auth/register` · `/auth/login` · `/auth/refresh` · `/auth/logout` · `/auth/demo` |
| **Usuário** | `GET` e `PATCH /users/me` (nome, fuso horário, tema) · `POST /users/me/password` (troca de senha) |
| **Quadros** | `GET /boards` (`?archived=true`) · `POST /boards` · `GET`/`PATCH /boards/{id}` · `GET /board-templates` |
| **Colunas** | `POST /boards/{id}/columns` · `PATCH`/`DELETE /columns/{id}` · `POST /columns/{id}/move` · `POST /columns/{id}/restore` · `GET /boards/{id}/columns/trash` |
| **Cartões** | `POST /boards/{id}/tasks` · `GET`/`PATCH`/`DELETE /tasks/{id}` · `POST /tasks/{id}/move` · `POST /tasks/{id}/restore` · `DELETE /tasks/{id}/permanent` · `GET /boards/{id}/tasks/trash` |
| **Subtarefas** | `POST /tasks/{id}/subtasks` · `PATCH`/`DELETE /subtasks/{id}` · `POST /subtasks/{id}/move` |
| **Etiquetas** | `GET`/`POST /boards/{id}/labels` · `PATCH`/`DELETE /labels/{id}` |
| **Atividades** | `GET /tasks/{id}/activities` · `GET /boards/{id}/activity` (com cursor `before`) |
| **Foco** | `GET /focus/active` · `POST /focus/start` · `POST /focus/stop` · `GET /tasks/{id}/focus-sessions` |
| **Analytics** | `GET /boards/{id}/analytics` (`?from=aaaa-mm-dd&to=aaaa-mm-dd`, série semanal em `weekly`) |
| **Portabilidade** | `GET /boards/{id}/export/json` (com assinatura `integrity`) · `GET /boards/{id}/export/csv` · `POST /boards/{id}/import/json` (cabeçalho `X-Backup-Integrity`) |
| **Assistente** | `GET /assistant/status` · `POST /assistant/chat` (opcional, só com `ANTHROPIC_API_KEY`) |
| **Equipe** | `GET`/`POST /boards/{id}/members` · `PATCH`/`DELETE /boards/{id}/members/{userId}` · `DELETE /boards/{id}/invites/{inviteId}` |
| **Presença e chat** | `POST`/`DELETE /boards/{id}/presence` · `GET`/`POST /boards/{id}/messages` (`?after=`) · `POST /boards/{id}/messages/read` · `DELETE /boards/{id}/messages/{msgId}` |
| **Notificações** | `GET /notifications` · `POST /notifications/{id}/read` · `POST /notifications/read-all` |
| **Pastas** | `GET /folders` · `POST /folders` · `PATCH`/`DELETE /folders/{id}` (o quadro muda de pasta por `PATCH /boards/{id}` com `folderId` ou `clearFolder`) |

## Acessibilidade

O projeto adota o **WCAG 2.2 nível AA** como meta de projeto. O que está implementado:

- **Arrastar com alternativa (2.5.7):** todo movimento por arrasto também pode ser feito por botões, seletor de coluna ou teclado. O arrasto por teclado usa `Espaço`/`Enter` para pegar, setas para mover, `Esc` para cancelar, com anúncios em português.
- **Tamanho dos alvos (2.5.8)** e **foco não obscurecido (2.4.11):** controles com no mínimo 28px e `scroll-padding` para que barras fixas e o dock não cubram o elemento focado.
- **Anel de foco duplo** (faixa interna + externa), visível sobre qualquer superfície, nos dois temas.
- **Regiões vivas:** `role="status"` para confirmações e `role="alert"` para falhas (como o rollback do Optimistic UI). O relógio do timer **não** é anunciado a cada segundo.
- **Estado nunca só por cor:** prioridade (ícone + texto), limite WIP (texto), prazo atrasado (texto), aba ativa (`aria-current` + peso) e opção da paleta (barra lateral).
- **Contraste:** os pares de cor dos *tokens* foram calculados (texto ≥ 4,5:1; bordas de controle e anel de foco ≥ 3:1) nos temas claro e escuro.
- **Paleta de comandos** no padrão *combobox/listbox*, filtros com contagem anunciada, menus e painéis fechando com `Esc`.
- `prefers-reduced-motion`, `prefers-color-scheme` e `prefers-contrast`.
- **Autenticação acessível (3.3.8):** o formulário aceita gerenciadores de senha e colar texto.
- **Área segura da barra lateral (v4.2):** só a lista de navegação rola; o perfil, o seletor de tema e o bloco "Online agora" nunca são cortados, na vertical nem na horizontal. Nada fica atrás do cabeçalho fixo (`scroll-padding-block`), e a árvore de pastas trunca o texto em vez de alargar a coluna.

> **Nota:** testes automáticos (axe) não substituem a avaliação manual. Antes de afirmar conformidade, valide com leitor de tela (NVDA/VoiceOver), navegação só por teclado e zoom de 200%.

## Design system

Direção visual **"Soft Clay"**: **neumorfismo** para a estrutura e **claymorphism** para os objetos.

- **Neumorfismo (estrutura):** barras, trilhos das colunas, abas e campos usam a mesma cor do fundo e ganham relevo só por sombras (luz no canto superior esquerdo). Campos e trilhos são "afundados"; botões ficam em alto relevo e afundam ao clicar.
- **Claymorphism (objetos):** cartões, chips, botões principais, balões do chat e KPIs parecem "massinha": cantos de 22–28px, sombra externa macia, brilho interno em cima e sombra interna embaixo, cores pastel e uma leve animação elástica ao aparecer.
- **Identidade:** violeta argila (`#5B4BD5`) com gradiente; trilhos por categoria (A fazer azul, Em andamento lilás, Concluído menta); Nunito nos títulos.
- **Acessibilidade primeiro:** o neumorfismo puro costuma falhar em contraste; aqui texto tem ≥ 4,5:1, e campos mantêm uma borda de 1,5px com ≥ 3:1, além do anel de foco duplo. Com `prefers-contrast: more`, as sombras viram bordas nítidas; com `prefers-reduced-motion`, as animações somem.

Os *design tokens* ficam em `frontend/styles/`:

| Arquivo | Conteúdo |
|---|---|
| `tokens.css` | cores (claro/escuro), relevos neumórficos (`--neu-*`), volumes de argila (`--clay-*`), pastéis, prioridades, 10 famílias de etiqueta, anel de foco, espaçamento, raios, movimento |
| `kanban.css` | trilhos das colunas, cartões, etiquetas, WIP, progresso e "adicionar cartão" |
| `shell.css` | barras, abas, dock do timer, drawers, paleta de comandos, login, estados vazios, esqueleto e microinterações |
| `assistant.css` | botão e painel do Assistente Pulse |
| `team.css` | barra lateral, árvore de pastas, equipe e acessos, presença, chat e notificações |

**Temas:** sem atributo `data-theme` = *Automático* (segue o sistema); `data-theme="light"` ou `"dark"` força o tema. A preferência fica em cookie (sem *flash* de tema errado) e na conta do usuário.

## Como executar

### Pré-requisitos

| Ferramenta | Versão |
|---|---|
| **JDK** | **21** (exatamente; versões acima não são suportadas pelas dependências atuais) |
| **Node.js** | 20 ou superior |
| **IntelliJ IDEA** | opcional (já traz o Maven embutido). Sem o IntelliJ, instale o Maven 3.9+ |
| **Docker** | opcional, só para subir tudo com um comando (veja [Docker e Kubernetes](#docker-e-kubernetes)) |

> **Com pressa?** Se tiver Docker, pule os passos 1 e 2: `cp deploy/compose/.env.example deploy/compose/.env`, edite os dois segredos e rode `make docker-up`.

> O `Makefile` na raiz reúne os comandos usados neste README. `make help` lista todos.

### 1. Back-end (API em `http://localhost:8080`)

**Pelo IntelliJ IDEA (recomendado):**
1. `File → Open` e selecione `backend/pom.xml` (abrir como projeto).
2. `File → Project Structure → Project → SDK`: JDK 21.
3. `Settings → Build, Execution, Deployment → Compiler → Annotation Processors`: ative *Enable annotation processing* (Lombok).
4. Abra `PulseBoardApplication.java` e clique no ícone verde ao lado do `main`.

**Pelo terminal (com Maven instalado):**
```bash
cd backend
mvn spring-boot:run
```

O banco SQLite é criado em `backend/data/pulseboard.db` na primeira execução. Defina `JWT_SECRET` (32+ caracteres) fora do ambiente de desenvolvimento.

### 2. Front-end (`http://localhost:3000`)

```bash
cd frontend
npm install
npm run dev
```

### 3. Primeiro acesso

Na tela de login, clique em **Usar dados de exemplo**. Isso cria uma **conta demo só deste navegador** (identificada por um cookie `httpOnly`), com um quadro, uma equipe de exemplo (Ana, Bruno e Carla, com papéis e cargos diferentes), mensagens no chat e notificações. Ao clicar de novo no mesmo navegador, você volta para a mesma conta; outro navegador ganha outra conta. Para desativar esse atalho em produção, defina `app.demo.enabled: false` no `application.yml`.

> Até a v4.0 todos os visitantes dividiam a conta `maracuja@email.com`. Em bancos antigos ela continua existindo e entra com `maracuja123`.

> **Largura mínima: 1024px.** O PulseBoard é uma ferramenta de desktop e não tem layout para celular.

### Configuração (`backend/src/main/resources/application.yml`)

| Chave | Padrão | Descrição |
|---|---|---|
| `app.jwt.secret` | valor de desenvolvimento | segredo de assinatura (use a variável `JWT_SECRET`) |
| `app.jwt.ttl-minutes` | `15` | validade do token de acesso |
| `app.jwt.refresh-ttl-days` | `7` | validade do *refresh token* |
| `app.trash.retention-days` | `30` | dias até a limpeza definitiva da lixeira |
| `app.demo.enabled` | `true` | habilita `POST /auth/demo` |
| `app.security.hash-secret` | igual ao `JWT_SECRET` | segredo mestre dos HMACs de sessão e de backup (variável `HASH_SECRET`, 32+ caracteres) |
| `app.security.secure-cookie` | `false` | `true` em produção (HTTPS): cookie de refresh com `Secure` (variável `SECURE_COOKIE`) |
| `app.assistant.api-key` | vazio | chave da Anthropic para o assistente usar um LLM (variável `ANTHROPIC_API_KEY`); vazio = só o modo local |
| `app.assistant.model` | `claude-haiku-5-5` | modelo usado pelo assistente (variável `ASSISTANT_MODEL`) |

> **Front-end em produção:** o endereço da API (`API_URL`) entra no `next build`, porque os `rewrites` do Next são resolvidos na hora do build. Defina-o antes de gerar o build (ex.: `API_URL=https://api.exemplo.com npm run build`) — nas imagens Docker ele é um `--build-arg`, não uma variável de ambiente do contêiner.

## Aplicativo desktop (Electron)

O PulseBoard roda como aplicativo nativo em Windows, macOS e Linux. O código fica em [`desktop/`](desktop/README.md).

### Como funciona

A janela do Electron não embute uma cópia do app: ela **sobe o mesmo build de produção do Next** (`output: "standalone"`) em um processo filho, numa porta aleatória de `127.0.0.1`, e aponta a janela para lá. É o mesmo binário testado na web, sem código duplicado.

```text
┌─ Processo principal (Node) ─────────────────┐
│  fork(server.js) com ELECTRON_RUN_AS_NODE   │ → http://127.0.0.1:<porta aleatória>
│  janela, menu pt-BR, estado da janela       │
└──────────────┬──────────────────────────────┘
               │ contextBridge (só leitura)
┌──────────────┴──────────────────────────────┐
│ Renderizador: sem Node, sandbox, isolado    │
└─────────────────────────────────────────────┘
```

### Rodar e empacotar

```bash
# 1. gere o bundle standalone do front (uma vez, ou a cada mudança)
cd frontend && API_URL=http://localhost:8080 npm run build:standalone

# 2. rode o app (com a API no ar)
cd ../desktop && npm install && npm start

# 3. gere o instalador do seu sistema (.AppImage/.deb, .exe ou .dmg em desktop/dist)
npm run dist
```

Para apontar o aplicativo para um servidor já existente, em vez do servidor embutido: `npm start -- --url=https://pulseboard.exemplo.com` (ou a variável `PULSEBOARD_URL`).

### Segurança da janela

| Medida | O que faz |
|---|---|
| `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` | a página não alcança o Node nem o sistema de arquivos |
| `preload.js` com `contextBridge` | expõe só `{ isDesktop, version, platform }` em `window.pulseboardDesktop` |
| `setWindowOpenHandler` + `will-navigate` | links externos abrem no navegador do sistema; a janela nunca navega para fora da origem local |
| `setPermissionRequestHandler` | nega câmera, microfone, localização, notificações e afins |
| Trava de instância única | uma segunda execução foca a janela existente em vez de abrir outra |

## Docker e Kubernetes

Tudo o que é de implantação fica em [`deploy/`](deploy/README.md).

```text
deploy/
├── docker/          backend.Dockerfile · frontend.Dockerfile
├── compose/         docker-compose.yml · .env.example
└── k8s/
    ├── base/        namespace · PVC · Deployments · Service · Ingress · NetworkPolicy
    └── overlays/    dev (1 réplica) · prod (3 réplicas, TLS, cookies seguros)
```

### Docker Compose (ambiente completo em um comando)

```bash
cp deploy/compose/.env.example deploy/compose/.env   # defina JWT_SECRET e HASH_SECRET
make docker-up                                       # ou: docker compose -f deploy/compose/docker-compose.yml up --build
```

O front fica em `http://localhost:3000` e a API em `http://localhost:8080`. O banco mora em um volume nomeado, então `docker compose down` **não** apaga os dados (`down -v` apaga).

As duas imagens são **multi-stage** (compilação separada da execução), rodam com **usuário sem privilégios**, têm `HEALTHCHECK` e usam cache do BuildKit para Maven e npm.

### Kubernetes

```bash
kubectl apply -k deploy/k8s/overlays/dev     # ambiente de desenvolvimento
kubectl apply -k deploy/k8s/overlays/prod    # produção (ajuste o host e o Secret antes)
```

| Objeto | Por quê |
|---|---|
| API: **1 réplica**, `strategy: Recreate`, PVC `ReadWriteOnce` | o SQLite tem um único escritor; duas réplicas no mesmo arquivo o corromperiam |
| Front: **2–3 réplicas** + `PodDisruptionBudget` | sem estado, escala à vontade e sobrevive a manutenções de nó |
| `readOnlyRootFilesystem`, `runAsNonRoot`, `drop: [ALL]` | o contêiner não escreve fora do volume de dados e do `/tmp` |
| `NetworkPolicy` | só o front fala com a API; a API não recebe tráfego de fora |
| Sondas `startup`, `readiness` e `liveness` | o Spring Boot demora a subir; sem a `startupProbe` o pod seria reiniciado em laço |
| `Secret` fora do repositório (`secret.example.yaml` é só modelo) | `JWT_SECRET` e `HASH_SECRET` nunca são versionados |

> **Transparência:** os manifestos foram validados como YAML, mas **não** foram aplicados em um cluster real nem passaram por `kubeval`/`kubectl --dry-run` aqui. Rode `kubectl apply -k ... --dry-run=server` antes de confiar neles em produção.

## Testes

| Suíte | Cobertura | Como rodar |
|---|---|---|
| **Back-end** (JUnit 5, 45 testes) | autenticação, isolamento entre usuários, idempotência, conflito de versão (`409`), Cycle Time, lixeira e limpeza, quadros, perfil, etiquetas, subtarefas, analytics e feed; **segurança v4**: Argon2id e migração de BCrypt, senha comum, bloqueio `429`, anti-enumeração, reuso de *refresh token*, troca de senha, backup assinado/adulterado, assistente; **equipe v4.1**: papéis e 404 para quem é de fora, regras de administrador, convite aceito no cadastro, favorito pessoal, responsável, menções, presença e demo por navegador; **pastas v4.2**: pasta pessoal criada com o nome da pessoa, quadro novo caindo nela, criar/mover/renomear/excluir sem perder quadro, pasta é privada e pessoal; SQLite **real** em arquivo temporário | `cd backend` · `mvn test` (ou `make test-api`) |
| **Front-end** (Vitest + MSW, 47 testes) | ordem otimista, rollback e anúncios do `useMoveTask`, cálculo de vizinhos do arrastar, estado na URL, temas, **motor do assistente**, **busca da paleta**, **força de senha**, **menções e regras de equipe**, **agrupamento por pastas** e **limpeza do cache entre contas** | `cd frontend` · `npm test` (ou `make test-web`) |
| **Ponta a ponta** (Playwright + axe, 9 testes) | auditoria WCAG 2.2 AA (login e quadro, sistema claro e escuro), mover por botão com anúncio, rollback com falha simulada, paleta aplicando tema e assistente respondendo (com axe), equipe e chat (com axe) e troca de conta sem herdar dados | com a API no ar: `npx playwright install chromium` · `npm run e2e` |

## Estrutura do projeto

```text
pulseboard/
├── backend/
│   └── src/
│       ├── main/java/com/pulseboard/
│       │   ├── auth/      # JWT, login, refresh, perfil, Argon2id, limite de tentativas, política de senha
│       │   ├── assistant/ # chatbot com LLM opcional
│       │   ├── team/      # membros, papéis, convites, presença, chat e notificações
│       │   ├── folder/    # pastas pessoais e de projeto
│       │   ├── board/     # quadros, colunas, analytics, importação e exportação (backup assinado)
│       │   ├── task/      # cartões, subtarefas, etiquetas, atividades, lixeira
│       │   ├── focus/     # sessões de foco
│       │   └── common/    # índice fracionário, HMAC (KeyedHash), tratamento de erros
│       ├── main/resources/db/migration/   # Flyway
│       └── test/          # integração (SQLite real) e unitários
├── frontend/
│   ├── app/               # rotas (login, quadro)
│   ├── components/        # BoardCanvas, BoardColumn, CardView, FilterBar, FocusTimerBar, ...
│   ├── features/board/    # modelo, regras de arrasto, hooks otimistas, estado na URL
│   ├── features/assistant/# motor local do Assistente Pulse
│   ├── features/commands/ # comandos e busca da paleta (Ctrl + K)
│   ├── features/team/     # modelo da equipe, menções, hooks de presença/chat/notificações
│   ├── features/folders/  # agrupamento dos quadros por pasta e mutações
│   ├── lib/               # api, anunciador (aria-live), tema, senha, texto sem acento
│   ├── styles/            # tokens.css, kanban.css, shell.css, assistant.css, team.css
│   ├── tests/             # Vitest + MSW
│   └── e2e/               # Playwright + axe
├── desktop/               # app Electron (main.js, preload.js, electron-builder)
├── deploy/
│   ├── docker/            # Dockerfiles multi-stage da API e do front
│   ├── compose/           # docker-compose.yml e .env.example
│   └── k8s/               # base/ + overlays/dev e overlays/prod (Kustomize)
├── docs/screenshots/      # capturas usadas neste README
├── Makefile               # make help lista os comandos
└── .github/workflows/     # CI
```

## Segurança

### Hash em cada camada

| Dado | Como é protegido |
|---|---|
| **Senha** | **Argon2id** (19 MiB de memória, 2 iterações, sal aleatório de 16 bytes por senha), gravado como `{argon2}...`. Hashes BCrypt da v3 continuam válidos e são **refeitos em Argon2id no próximo login**. |
| **Refresh token** | o valor real fica só no cookie `httpOnly`; o banco guarda o **HMAC-SHA256** dele, com chave do servidor. Mesmo com o banco vazado, os tokens não podem ser usados nem testados por força bruta. |
| **Backup JSON** | campo `integrity` = **HMAC-SHA256** da forma canônica do backup. Um arquivo alterado à mão é recusado na importação. |
| **Chaves** | cada finalidade usa uma subchave derivada do segredo mestre (`HASH_SECRET`); comparações em tempo constante. |

### Outras proteções
- **Bloqueio de força bruta:** 5 senhas erradas para o mesmo e-mail bloqueiam o login por 1 min, dobrando a cada novo bloqueio até 15 min (`429` com `Retry-After`).
- **Anti-enumeração:** e-mail inexistente e senha errada recebem a mesma mensagem e o mesmo custo de hash.
- **Roubo de sessão:** se um *refresh token* já trocado for usado de novo, todas as sessões do usuário são encerradas.
- **Política de senha** (NIST SP 800-63B): 8 a 128 caracteres, sem senhas muito comuns, repetitivas ou que contenham o e-mail. O cadastro mostra um medidor de força.
- **Troca de senha** confere a atual e encerra as outras sessões.
- Token de acesso curto; **autorização por papel** em todos os endpoints, centralizada em `BoardAccess` (quem não é membro recebe `404`, papel insuficiente recebe `403` com explicação).
- **Isolamento no navegador:** login e logout apagam o cache do React Query; comandos recentes ficam guardados por usuário; a conta demo é única por navegador.
- Validação com Bean Validation e erros em *Problem Details*, sem vazar detalhes internos. Markdown renderizado sem HTML bruto.
- Cabeçalhos: CSP, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` e `nosniff`.
- O assistente com LLM recebe só um resumo do quadro (títulos, colunas, prazos), nunca descrições nem a chave da API, que fica no servidor.

**Antes de publicar:** defina `JWT_SECRET` e `HASH_SECRET` (diferentes, 32+ caracteres), `SECURE_COOKIE=true`, desative `app.demo.enabled` e sirva tudo sob HTTPS. O limite de tentativas é em memória: com várias instâncias da API, mova-o para um armazenamento compartilhado (ex.: Redis).

## Solução de problemas

| Sintoma | Causa provável e solução |
|---|---|
| `ECONNREFUSED` ao entrar ou usar os dados de exemplo | A API não está rodando. Suba a `PulseBoardApplication` e confira `http://localhost:8080/swagger-ui.html`. |
| A API encerra na inicialização com erro de pasta `data` | Use a versão atual: `PulseBoardApplication` cria a pasta sozinha. |
| Erro de versão do Java ou de compilação | Use o **JDK 21** exato e ative o *annotation processing* (Lombok). |
| `Rendered more hooks than during the previous render` | Hook declarado depois de um `return` antecipado em `page.tsx`; mantenha todos os hooks antes dos `return`. |
| As fontes Geist/Nunito não carregam | `next/font/google` baixa os arquivos na primeira execução e precisa de internet. |
| `429 Muitas tentativas de login` | Bloqueio contra força bruta após 5 senhas erradas. Aguarde o tempo indicado (até 15 min) ou reinicie a API em desenvolvimento. |
| "O backup foi alterado ou está corrompido" | O arquivo JSON foi editado depois de exportado, ou veio de um servidor com outro `HASH_SECRET`. Exporte de novo. |
| `Unauthorized` ao cadastrar | A senha precisa ter de 8 a 128 caracteres e não pode ser muito comum. |
| O app Electron abre uma janela em branco ou reclama do servidor | Falta o bundle standalone. Rode `cd frontend && npm run build:standalone` antes de `npm start` em `desktop/`. Rodar `next dev` depois disso apaga o `.next/standalone`: gere de novo. |
| `npm start` no desktop encerra na hora, sem erro | Já existe uma instância aberta (trava de instância única). Feche a janela anterior ou encerre o processo `electron`. |
| O front em Docker aponta para a API errada | `API_URL` é `--build-arg`, não variável do contêiner: reconstrua a imagem com `--build-arg API_URL=...`. |
| Pods da API em `CrashLoopBackOff` no Kubernetes | Em geral é o `Secret` ausente (`JWT_SECRET`/`HASH_SECRET`) ou o PVC já preso a outro pod. Veja `kubectl logs` e `kubectl describe pvc`. |

## Limitações e roadmap

- [ ] **Tempo real no lugar da consulta repetida:** hoje presença, chat e notificações usam *polling*. O próximo passo é SSE ou WebSocket.
- [ ] Interface para **renomear quadro**, **editar etiqueta** e **reordenar subtarefa** (os endpoints já existem).
- [ ] **Pausar** o timer de foco (exige novo endpoint).
- [ ] Teste E2E no CI (hoje roda localmente com a API no ar).
- [ ] **Arrastar quadros entre pastas** na barra lateral (hoje é por menu, seletor e paleta de comandos).
- [ ] **PostgreSQL opcional:** com SQLite a API fica presa a uma réplica no Kubernetes.
- [ ] Assinar e notarizar os instaladores de desktop (hoje saem sem assinatura).
- [x] *Rate limiting* no login (v4).
- [ ] Política de CSRF e limite de tentativas compartilhado entre instâncias para produção.
- [ ] Consulta de senhas vazadas (Have I Been Pwned, k-anonymity) no cadastro.
- [ ] Busca de texto completo (FTS5) e filtros salvos.
- [x] Compartilhamento de quadros com papéis, chat e notificações (v4.1).
- [ ] Atualização em tempo real por SSE/WebSocket (hoje é por consulta periódica: 4 s no chat aberto, 15 s na presença).
- [ ] Convite por e-mail de verdade (hoje o convite fica pendente até a pessoa se cadastrar com o e-mail).
- [ ] Reavaliação manual de acessibilidade com leitores de tela.

Desenvolvido por **<seu nome>** · [LinkedIn](https://www.linkedin.com/in/aquilesmb) · [GitHub](https://github.com/AquilesMBoni)

### Créditos
- Fonte [Geist](https://vercel.com/font) (Vercel), licença OFL.
- Fonte [Nunito](https://fonts.google.com/specimen/Nunito), licença OFL.
- Ícones no estilo [Lucide](https://lucide.dev), licença ISC.
- Arrastar e soltar com [dnd-kit](https://dndkit.com).
