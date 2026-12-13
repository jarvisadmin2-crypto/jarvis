// J.A.R.V.I.S. — Electron main process (Windows desktop shell)
//
// Loads the packaged frontend (dist/index.html) via file:// in production,
// or the Vite dev server when JARVIS_DEV_URL is set (electron:dev).
// The renderer talks to the deployed Nitro/Neon API over HTTPS using
// VITE_API_BASE_URL baked in at build time — no server code runs locally.
const { app, BrowserWindow, shell } = require("electron");
const path = require("path");

const DEV_URL = process.env.JARVIS_DEV_URL || "";

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 375,
    minHeight: 640,
    title: "J.A.R.V.I.S. — Legally Distinguished Industries",
    backgroundColor: "#07111a",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "..", "build", "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // External links (YouTube, docs) open in the user's default browser
  // instead of navigating the app window away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  if (DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
  return win;
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
