# PulseBoard v4.2: pastas, desktop com Electron e DevOps (Docker + Kubernetes)

Esta versão fecha três frentes pedidas: **organizar os quadros em pastas** (no app e no repositório), **assumir o escopo de desktop** com um aplicativo Electron e uma estrutura de implantação completa, e **corrigir os três bugs visuais** apontados nas capturas.

---

## 1. Correção dos bugs visuais

| Bug | Causa | Correção |
|---|---|---|
| A **área segura da barra lateral não era respeitada**, na vertical e na horizontal: o seletor de tema e o bloco "Online agora" eram cortados embaixo, e textos longos empurravam a coluna para fora | a barra inteira era um único bloco com `overflow` no container errado; os três botões de tema não cabiam em 288px e nada limitava a largura do texto | `.app-shell` passou a usar `grid-template-columns: var(--sidebar-w) minmax(0, 1fr)`; só `.pulse-sidebar__nav` rola (`flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable`), e todo o resto é `flex-shrink: 0`. Os botões de tema viraram um grid de 3 colunas `minmax(0, 1fr)`, e nomes longos truncam com `min-width: 0` em vez de alargar a coluna |
| O **menu passava por cima dos cartões sem desfoque**: pedaços de cartão apareciam nítidos nas frestas do cabeçalho fixo | o `backdrop-filter` estava em um `::before` dentro de um elemento com `isolation: isolate`. Um contexto de empilhamento vira **backdrop root**: o filho não tem nada atrás para desfocar | o desfoque foi para o **próprio** `.board-header` (`backdrop-filter: blur(18px) saturate(1.3)`), com fundo em gradiente translúcido (`color-mix`), sem `isolation` e sem `::before`. As duas barras internas deixaram de ser `sticky` individualmente e agora viajam dentro de um único cabeçalho fixo |
| O botão do **assistente ficava embaixo do "Iniciar foco"** | eram dois elementos `position: fixed` concorrendo pelo mesmo canto | os dois passaram a morar em uma pilha `.pulse-dock` (`flex-direction: column`), com o assistente acima. O dock não captura cliques (`pointer-events: none`), só os filhos |

Checagens automatizadas no navegador cobrindo exatamente esses pontos: *área segura vertical*, *área segura horizontal*, *só a navegação rola*, *cabeçalho fixo com blur* e *assistente acima do Iniciar foco*.

---

## 2. Pastas

Feitas nos dois sentidos pedidos: **pastas dentro do app** (estilo ClickUp) e **pastas no repositório** (DevOps, na seção 4).

### No app

- Toda pessoa ganha, no cadastro, uma **pasta pessoal com o próprio nome**. Ela não pode ser excluída, e quadros novos caem nela.
- **Pastas de projeto** coloridas (até 60 por pessoa), criadas, renomeadas, recoloridas e excluídas na janela *Organizar pastas*. **Excluir pasta não apaga quadro**: os quadros vão para "Sem pasta".
- A barra lateral virou uma **árvore**: contagem por pasta, estado aberto/fechado guardado por usuário (`pb_open_folders:<userId>`) e abertura automática da pasta do quadro atual.
- Três caminhos para mover um quadro: o seletor na janela de pastas, o menu da barra lateral e a **paleta de comandos** (grupo **Pastas**: "Mover este quadro para *X*", "Tirar este quadro da pasta", "Criar pasta", "Organizar pastas").
- **A pasta é pessoal.** Fica em `board_member.folder_id`, não em `board`: cada membro organiza o mesmo quadro compartilhado do seu jeito, igual ao favorito, e ninguém vê as pastas de ninguém.

### Back-end

- Migração `V4__folders.sql`: tabela `folder` (`user_id`, `name`, `kind` PERSONAL|PROJECT, `color_token`, `position`), índice parcial `ux_folder_personal` garantindo **uma única pasta pessoal por usuário**, e a coluna `board_member.folder_id`.
- A migração **cria retroativamente** a pasta pessoal de cada conta existente, com o nome de exibição da pessoa, e arquiva nela os quadros de que ela é Proprietária.
- Endpoints novos: `GET /folders`, `POST /folders`, `PATCH /folders/{id}`, `DELETE /folders/{id}`. O quadro muda de pasta por `PATCH /boards/{id}` com `folderId` ou `clearFolder`; uma pasta de outro dono responde `422`.
- Ordem das pastas por índice fracionário (`FractionalIndex`), como colunas e cartões.

---

## 3. Escopo: só desktop

O layout de uma coluna para celular foi removido, junto com o menu sanduíche e a gaveta. A janela tem **largura mínima de 1024px** (`min-width` no `.app-shell` e no aplicativo Electron). As capturas de celular saíram do README.

Motivo: um quadro Kanban com arrasto, várias colunas, chat e presença lado a lado nunca seria confortável em 390px, e manter os dois layouts dobrava o custo de cada ajuste visual. Assumir o escopo deixou o código menor e as regras de área segura muito mais simples.

---

## 4. DevOps: Docker, Kubernetes e a estrutura de pastas do repositório

```text
deploy/
├── docker/
│   ├── backend.Dockerfile      maven:3.9-temurin-21 → temurin:21-jre-alpine
│   └── frontend.Dockerfile     node:22-alpine, deps → build → runtime
├── compose/
│   ├── docker-compose.yml      API + front + volume do banco
│   └── .env.example            JWT_SECRET e HASH_SECRET obrigatórios
├── k8s/
│   ├── base/                   namespace, PVC, Deployments, Services, Ingress, NetworkPolicy, PDB
│   └── overlays/
│       ├── dev/                1 réplica, Secret de exemplo
│       └── prod/               3 réplicas do front, TLS com cert-manager, SECURE_COOKIE, demo desligado
└── README.md
```

E, na raiz: `Makefile` (`make help` lista tudo), `.dockerignore` e `.github/workflows/ci.yml` com quatro jobs (back-end, front-end, imagens e manifestos).

### Decisões

- **Imagens multi-stage**, com usuário sem privilégios, `HEALTHCHECK` e cache do BuildKit para Maven e npm. A imagem final da API é um JRE, não um JDK com Maven.
- **`output: "standalone"` no Next**, o que reduz a imagem do front e é também o que o Electron executa.
- **`API_URL` é `--build-arg`**, não variável de ambiente do contêiner: os `rewrites` do Next são resolvidos no `next build`. Isso está documentado no README e no `deploy/README.md`, porque é a pegadinha mais provável.
- **API com 1 réplica e `strategy: Recreate`**; o SQLite tem um único escritor e o volume é `ReadWriteOnce`. Um rolling update com duas réplicas no mesmo arquivo o corromperia. O front, sem estado, roda com 2–3 réplicas e `PodDisruptionBudget`.
- **Endurecimento:** `runAsNonRoot`, `readOnlyRootFilesystem` (com `emptyDir` em `/tmp`), `capabilities.drop: [ALL]`, `NetworkPolicy` deixando só o front falar com a API, e `Secret` fora do repositório (`secret.example.yaml` é apenas modelo).
- **`startupProbe`** separada da `liveness`: o Spring Boot demora a subir e, sem ela, o pod seria reiniciado em laço.

---

## 5. Aplicativo desktop (Electron)

Novo diretório `desktop/`: `main.js`, `preload.js`, `package.json` (electron-builder) e um README próprio.

- A janela **não embute uma cópia do app**: o processo principal faz `fork` do servidor standalone do Next com `ELECTRON_RUN_AS_NODE`, em uma porta aleatória de `127.0.0.1`, e aponta a janela para lá. É o mesmo build testado na web.
- Alternativa para um servidor já existente: `--url=` ou `PULSEBOARD_URL`.
- Tamanho e posição da janela são lembrados entre execuções; menu em português (Arquivo/Editar/Exibir/Ajuda) com zoom e tela cheia; trava de instância única.
- **Segurança:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; o `preload` expõe só `{ isDesktop, version, platform }`; `setWindowOpenHandler` e `will-navigate` mandam links externos para o navegador do sistema e impedem a janela de sair da origem local; `setPermissionRequestHandler` nega câmera, microfone, localização e notificações.
- `npm run dist` gera AppImage e `.deb` no Linux, NSIS no Windows e `.dmg` no macOS.
- A tela de atalhos passou a mostrar os atalhos exclusivos do desktop quando roda no Electron (detectado por `window.pulseboardDesktop`).

---

## 6. Testes

- **Back-end:** 41 → **45** testes. Os quatro novos cobrem pastas: a pasta pessoal nasce com o nome da pessoa e o quadro novo cai nela; criar, mover, renomear e excluir sem perder quadro; a pasta é privada e a pessoal não pode ser excluída; a pasta é pessoal como o favorito (dois membros, duas organizações do mesmo quadro).
- **Front-end:** 43 → **47** testes, com quatro para `groupBoards` (ordem pessoal → projetos → "Sem pasta", favoritos primeiro, grupo virtual só quando tem quadro).
- Verificação visual no navegador ampliada para **41 checagens**, incluindo as cinco dos bugs corrigidos e a navegação pela árvore de pastas.
- Auditoria axe-core sem violações nas telas de quadro, equipe, chat e pastas, em 1440px e 1280px.

### Limites desta verificação (honestamente)

- O **Maven Central está bloqueado** no ambiente onde a v4.2 foi montada, então o back-end **não pôde ser compilado nem testado com `mvn`** aqui. O que foi feito: *delombok* das fontes e **checagem de tipos do Java inteiro contra stubs gerados** das dependências (0 erros), mais a execução das classes puras (índice fracionário, hashing, regras de equipe) com um JUnit mínimo. **Rode `mvn test` na sua máquina** antes de confiar nos 45 testes.
- `kubectl` e `kustomize` **não estão instalados** aqui: os 15 arquivos de manifesto foram validados como YAML, mas **não** passaram por `kubectl --dry-run` nem foram aplicados em cluster.
- As imagens Docker **não foram construídas** (sem Docker no ambiente); os Dockerfiles foram escritos e revisados, não executados.
- O aplicativo Electron, esse sim, **foi executado de verdade**: janela aberta sob Xvfb, servidor embutido no ar, quadro carregado e a captura `19-desktop-electron.png` saiu da janela real.

---

## 7. Próximo passo combinado

Substituir a **consulta repetida** (*polling* de presença, chat e notificações) por atualização em tempo real (SSE ou WebSocket) — adiado a seu pedido para depois desta leva.
