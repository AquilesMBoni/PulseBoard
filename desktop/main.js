// PulseBoard Desktop — processo principal do Electron.
//
// Dois modos de funcionamento:
//   1. servidor embutido (padrão): sobe o build "standalone" do Next dentro do próprio app,
//      em uma porta livre do 127.0.0.1. Nada é exposto para a rede.
//   2. servidor remoto: com PULSEBOARD_URL (ou --url=...), só abre aquele endereço.
//
// Segurança: a janela roda com contextIsolation + sandbox e SEM Node; qualquer navegação para
// fora da origem do app vira um link no navegador padrão.
"use strict";

const { app, BrowserWindow, Menu, dialog, shell, session } = require("electron");
const { fork } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

const isDev = !app.isPackaged;
const REMOTE_URL = process.env.PULSEBOARD_URL
  || process.argv.find((a) => a.startsWith("--url="))?.slice("--url=".length)
  || "";
const MIN_WIDTH = 1024;
const MIN_HEIGHT = 700;

let mainWindow = null;
let server = null;
let appOrigin = "";

// ---------------------------------------------------------------- estado da janela
const stateFile = () => path.join(app.getPath("userData"), "window-state.json");

function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), "utf8"));
    if (typeof s.width === "number" && typeof s.height === "number") return s;
  } catch { /* primeira execução */ }
  return { width: 1440, height: 900 };
}

function saveState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getNormalBounds();
  try {
    fs.writeFileSync(stateFile(), JSON.stringify({ ...bounds, maximized: mainWindow.isMaximized() }));
  } catch { /* disco cheio ou sem permissão: não vale travar o fechamento */ }
}

// ---------------------------------------------------------------- servidor embutido
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function waitForPort(port, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = net.connect(port, "127.0.0.1");
      socket.once("connect", () => { socket.destroy(); resolve(); });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() > deadline) reject(new Error("o servidor interno não respondeu a tempo"));
        else setTimeout(tryOnce, 150);
      });
    };
    tryOnce();
  });
}

/** Pasta do build standalone do Next: dentro do pacote em produção, em ../frontend no repositório. */
function serverDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "server")
    : path.join(__dirname, "..", "frontend", ".next", "standalone");
}

async function startServer() {
  const dir = serverDir();
  const entry = path.join(dir, "server.js");
  if (!fs.existsSync(entry)) {
    throw new Error(
      `build do front-end não encontrado em ${dir}.\n\n` +
      "Rode `npm run build` dentro de frontend/ (ou `make desktop-build`) antes de abrir o app."
    );
  }
  const port = await freePort();
  // ELECTRON_RUN_AS_NODE faz o processo filho rodar como Node puro, usando o binário do Electron:
  // o app não precisa de um Node instalado na máquina do usuário.
  server = fork(entry, [], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  server.stdout?.on("data", (d) => process.stdout.write(`[web] ${d}`));
  server.stderr?.on("data", (d) => process.stderr.write(`[web] ${d}`));
  server.on("exit", (code) => {
    server = null;
    if (code !== 0 && !app.isQuitting) {
      dialog.showErrorBox("PulseBoard", "O servidor interno parou inesperadamente. Feche e abra o app de novo.");
    }
  });
  await waitForPort(port);
  return `http://127.0.0.1:${port}`;
}

function stopServer() {
  if (!server) return;
  server.kill();           // SIGTERM: o Next fecha as conexões e sai
  setTimeout(() => server?.kill("SIGKILL"), 3000).unref?.();
  server = null;
}

// ---------------------------------------------------------------- janela e segurança
function createWindow(url) {
  const state = loadState();
  mainWindow = new BrowserWindow({
    width: Math.max(state.width, MIN_WIDTH),
    height: Math.max(state.height, MIN_HEIGHT),
    x: state.x,
    y: state.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    title: "PulseBoard",
    backgroundColor: "#E7EBF3",
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true,
      devTools: isDev,
    },
  });
  if (state.maximized) mainWindow.maximize();
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("close", saveState);
  mainWindow.on("closed", () => { mainWindow = null; });
  mainWindow.webContents.on("did-fail-load", (_e, code, desc, failedUrl) => {
    if (code === -3) return; // navegação cancelada pelo próprio app
    dialog.showErrorBox("PulseBoard", `Não foi possível carregar ${failedUrl}\n${desc} (${code})`);
  });
  mainWindow.loadURL(url);
  return mainWindow;
}

function hardenSession() {
  // Nenhuma permissão de navegador é necessária (câmera, microfone, notificações...).
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

function hardenNavigation() {
  app.on("web-contents-created", (_e, contents) => {
    // Link externo abre no navegador padrão; nada abre outra janela do Electron.
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url) && !url.startsWith(appOrigin)) shell.openExternal(url);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, url) => {
      if (!url.startsWith(appOrigin)) {
        event.preventDefault();
        if (/^https?:\/\//i.test(url)) shell.openExternal(url);
      }
    });
    contents.on("will-attach-webview", (event) => event.preventDefault());
  });
}

// ---------------------------------------------------------------- menu (pt-BR)
function buildMenu() {
  const mac = process.platform === "darwin";
  const template = [
    ...(mac ? [{ role: "appMenu" }] : []),
    {
      label: "Arquivo",
      submenu: [
        { label: "Recarregar", accelerator: "CmdOrCtrl+R", click: () => mainWindow?.webContents.reload() },
        { type: "separator" },
        mac ? { role: "close", label: "Fechar" } : { role: "quit", label: "Sair" },
      ],
    },
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Desfazer" },
        { role: "redo", label: "Refazer" },
        { type: "separator" },
        { role: "cut", label: "Recortar" },
        { role: "copy", label: "Copiar" },
        { role: "paste", label: "Colar" },
        { role: "selectAll", label: "Selecionar tudo" },
      ],
    },
    {
      label: "Exibir",
      submenu: [
        { role: "resetZoom", label: "Tamanho normal" },
        { role: "zoomIn", label: "Aumentar zoom" },
        { role: "zoomOut", label: "Diminuir zoom" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Tela cheia" },
        ...(isDev ? [{ role: "toggleDevTools", label: "Ferramentas do desenvolvedor" }] : []),
      ],
    },
    {
      label: "Ajuda",
      submenu: [
        {
          label: "Atalhos do PulseBoard",
          click: () => dialog.showMessageBox(mainWindow, {
            type: "info",
            title: "Atalhos",
            message: "Dentro do app",
            detail: "Ctrl+K abre a paleta de comandos.\nEsc fecha painéis e menus.\nCom o foco na alça ⠿ de um cartão: Espaço pega, setas movem, Espaço solta.",
          }),
        },
        {
          label: "Sobre o PulseBoard",
          click: () => dialog.showMessageBox(mainWindow, {
            type: "info",
            title: "Sobre",
            message: `PulseBoard ${app.getVersion()}`,
            detail: `Kanban acessível para equipes.\nElectron ${process.versions.electron} · Chromium ${process.versions.chrome}\nServidor: ${appOrigin || "—"}`,
          }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------- ciclo de vida
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    hardenSession();
    hardenNavigation();
    try {
      appOrigin = REMOTE_URL || await startServer();
    } catch (err) {
      dialog.showErrorBox("PulseBoard", String(err.message || err));
      app.quit();
      return;
    }
    buildMenu();
    createWindow(appOrigin);

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(appOrigin);
    });
  });

  app.on("before-quit", () => { app.isQuitting = true; });
  app.on("will-quit", stopServer);
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
