// J.A.R.V.I.S. — Electron preload script.
// Exposes a minimal, safe bridge to the renderer. The app currently needs
// no privileged APIs; this exists so future features (e.g. native dialogs)
// have a typed, allow-listed surface instead of opening nodeIntegration.
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("jarvisDesktop", {
  platform: process.platform,
  isElectron: true,
});
