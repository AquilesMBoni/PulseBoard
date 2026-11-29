# PulseBoard v4.1: equipes, barra lateral e isolamento de dados

## Correções: dados de uma conta aparecendo em outra
| Problema | Causa | Correção |
|---|---|---|
| Conta nova mostrava o nome "Maracujá" e a lista de quadros da conta anterior (um quadro "de outro usuário" que não abria) | o cache do React Query sobrevivia ao logout/login no mesmo navegador | `resetClientState()` apaga o cache em todo login, cadastro, demo e logout (`lib/session.ts`) |
| Comandos recentes da paleta (com ids de quadros) passavam de uma conta para outra | `localStorage` sem dono | chave por usuário (`pb_recent_cmds:<id>`); a chave antiga é apagada |
| "Usar dados de exemplo" colocava todos os visitantes na **mesma conta** (um via o que o outro digitou) | conta demo fixa `maracuja@email.com` | conta demo **por navegador**, ligada a um cookie `httpOnly` cujo valor só fica no banco como HMAC |
| Abrir um quadro sem acesso mostrava só "Não foi possível carregar" | sem tratamento de 404 | tela "Quadro não encontrado" com atalho para outro quadro |

A auditoria do back-end confirmou que nenhum endpoint devolvia dados de outra conta. Com as equipes, a checagem por dono virou checagem por papel, centralizada em `BoardAccess`:
- **quem não é membro** recebe `404`, então nem a existência do quadro é revelada;
- **quem tem papel insuficiente** recebe `403`, com a explicação do que falta.

Outros pontos corrigidos na auditoria:
- O responsável de um cartão só pode ser membro do quadro.
- Etiquetas importadas aceitam só as cores conhecidas.
- O histórico do quadro escapava as aspas de títulos de forma errada; agora os títulos entram no histórico corretamente.

## Equipes (no estilo ClickUp)
- **Quadros compartilhados** com papéis:

| Papel | O que pode fazer |
|---|---|
| Proprietário | tudo; é o único que concede ou remove o papel de Administrador e não pode ser removido |
| Administrador | gerencia membros, colunas, importação, nome e arquivamento do quadro |
| Membro | cria, edita, move e atribui cartões; usa o timer |
| Observador | vê o quadro, exporta CSV e conversa no chat |

- **Cargo** de cada pessoa (texto livre), editável pela própria pessoa ou por administradores.
- **Controle de acesso:** adicionar por e-mail com papel e cargo, mudar papel, remover e sair do quadro. E-mail sem conta vira **convite pendente**, aceito no cadastro, e quem convidou é notificado.
- **Presença:** quem está com o quadro aberto aparece nos avatares do topo e em "Online agora" na barra lateral.
- **Chat da equipe** por quadro: @menções com autocompletar (↑ ↓ Enter), separação por dia e apagar mensagem (autor ou administrador). Contador de não lidas.
- **Notificações:** sino no topo e item na barra lateral. Cobrem menção, atribuição, cartão concluído, entrada no quadro, mudança de papel, remoção e convite aceito. Dá para marcar como lida ou marcar todas.
- **Responsável pelo cartão:** avatar no cartão, seletor no detalhe, filtro "Responsável" e "Meus cartões".
- O **Observador** vê o quadro sem os controles de edição; o detalhe do cartão abre só para leitura.
- Paleta (Ctrl+K) ganhou comandos de equipe, e o assistente responde "quais são meus cartões?", "quem está online?" e "cartões da Ana".

## Barra lateral
- Substitui o menu "Mais ações": logo, **perfil com foto** e nome do cadastro, cargo e papel.
- Seções:
  - "Este quadro": equipe, chat, notificações, atividade, lixeira e assistente;
  - "Meus quadros" e "Compartilhados comigo";
  - "Dados";
  - "Conta".
- "Online agora" e seletor de tema ficam no rodapé.
- **Foto de perfil:** recortada em quadrado e reduzida para 160×160 no navegador, então o servidor só recebe ~10 KB. O servidor só aceita *data URL* PNG, JPEG ou WebP.
- Recolhível para ícones (a preferência fica salva) e em gaveta no celular.
- Mantém o estilo: trilho neumórfico em relevo e itens, perfil e selos em argila.

## Colunas além da largura da tela
- **Setas** laterais de argila, presas no meio da altura da tela, que rolam uma coluna por vez.
- Contador "Colunas 1–4 de 6".
- **Névoa** nas bordas: máscara que esmaece as colunas cortadas, mais um leve desfoque. Só aparece do lado que tem conteúdo escondido.
- **Área segura:** `scroll-padding` de 88px, para que o foco do teclado nunca pare escondido debaixo da névoa.

## Banco de dados
- Migração `V3__teams.sql`:
  - novas tabelas `board_member`, `board_invite`, `board_message` e `notification`;
  - novas colunas `task.assignee_id`, `app_user.avatar` e `app_user.demo_token`.
- Todo quadro existente ganha o dono como Proprietário. O favorito virou pessoal (copiado para o membro).

## Testes
- Back-end: 31 → **41**. Novos testes de integração:
  - papéis e 404 para quem é de fora;
  - regras de administrador;
  - convite aceito no cadastro;
  - favorito pessoal;
  - validação de responsável;
  - menção e presença;
  - demo por navegador.

  E testes unitários puros de papéis, menções e presença.
- Front-end: 36 → **43**: menções, regras de papel, filtro de responsável na URL, assistente com equipe, limpeza do cache entre contas e recentes por usuário.
- E2E: **+2**:
  - equipe e chat com axe;
  - troca de conta sem herdar dados.
