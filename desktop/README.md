# PulseBoard Desktop (Electron)

O PulseBoard é um app de desktop: a interface é pensada para 1024px ou mais e não tem versão
para celular. Esta pasta empacota o mesmo front-end em uma janela própria.

## Por que Electron

- **Desempenho**: o build `standalone` do Next roda dentro do app, em `127.0.0.1`, sem passar
  pela rede e sem as camadas de um navegador cheio de abas e extensões.
- **Compatibilidade**: Chromium fixo e conhecido, igual em Windows, Linux e macOS — o que acaba
  com "no meu navegador está diferente".
- **Integração**: janela com tamanho e posição lembrados, menu em português, zoom e tela cheia.

## Rodar durante o desenvolvimento

```bash
cd frontend && npm run build     # gera .next/standalone
cd ../desktop && npm install && npm start
```

Para apontar para um servidor que já está no ar (e não subir nada local):

```bash
PULSEBOARD_URL=https://pulseboard.exemplo.com.br npm start
# ou, com o `npm run dev` do front rodando:
npm run start:remote
```

## Empacotar

```bash
make desktop-build          # equivale a: build do front + electron-builder
```

Sai em `desktop/dist/`: `.AppImage` e `.deb` no Linux, `.exe` (NSIS) no Windows e `.dmg` no macOS.
O empacotamento gera o instalador do sistema em que você roda o comando.

## Onde fica a API

O front resolve `/api` durante o **build** (`API_URL`), então a API que o app desktop procura é
a que estava configurada quando o front foi compilado. Para um servidor remoto:

```bash
cd frontend && API_URL=https://api.pulseboard.exemplo.com.br npm run build
cd ../desktop && npm run dist
```

## Segurança

| Medida | Efeito |
|---|---|
| `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` | a página não alcança Node nem o sistema de arquivos |
| `preload.js` expõe só 3 campos | nenhuma API privilegiada no `window` |
| `setWindowOpenHandler` + `will-navigate` | link externo abre no navegador padrão; o app não navega para fora |
| `setPermissionRequestHandler` nega tudo | sem câmera, microfone, notificações ou geolocalização |
| `will-attach-webview` bloqueado | nada de `<webview>` embutido |
| servidor em `127.0.0.1` com porta aleatória | o servidor interno não fica exposto na rede |
| DevTools só em desenvolvimento | no app empacotado, `devTools: false` |

A política de segurança de conteúdo (CSP) continua vindo do próprio Next (`next.config.mjs`).
