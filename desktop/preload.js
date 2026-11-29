// Ponte mínima entre o app e a página. Nada de Node no renderer: só estes três valores,
// usados para mostrar "app de desktop" na interface e a versão na tela "Sobre".
"use strict";
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("pulseboardDesktop", Object.freeze({
  isDesktop: true,
  version: process.env.npm_package_version ?? "",
  platform: process.platform,
}));
