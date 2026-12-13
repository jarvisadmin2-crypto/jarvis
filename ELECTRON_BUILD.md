# Electron Windows EXE build

J.A.R.V.I.S. can be packaged as a standalone Windows app with **Electron**:
the HTML/CSS/JS frontend (React + Vite) runs inside a Chromium window, and
**electron-builder** produces a proper installer.

## What you get

| File | What it is |
| --- | --- |
| `J.A.R.V.I.S.-1.2.0-setup.exe` | NSIS installer — double-click to install (per-user, no admin rights), Start Menu + desktop shortcuts, uninstaller included |
| `J.A.R.V.I.S.-1.2.0-portable.exe` | Portable app — runs without installing, nothing written outside a temp folder |

## How it works

```
src/ (React + Vite) ──vite build──▶ dist/ ──electron-builder──▶ release/*.exe
electron/main.cjs ── loads dist/index.html in a BrowserWindow
electron/preload.cjs ── safe bridge (contextIsolation on, nodeIntegration off)
electron-builder.yml ── NSIS + portable targets, icon, shortcuts
```

Key settings (`electron-builder.yml`):

- `win.target: nsis + portable`, x64
- NSIS `perMachine: false` — installs for the current user only
- `oneClick: false` + `allowToChangeInstallationDirectory: true` — the
  installer shows the familiar wizard (choose folder, shortcuts, finish)
- `asar: true` — app files packed into a single `app.asar` archive
- Icon: `build/icon.ico`

## Build locally

Prerequisites: Node.js 20+ and pnpm. No Rust needed (unlike the Tauri build).

```powershell
pnpm install
$env:VITE_API_BASE_URL = "https://your-deployed-api.example.com"
pnpm electron:build
```

Output lands in `release/`. For a quick unpackaged run:

```powershell
pnpm electron:dev
```

## Build via GitHub Actions

`.github/workflows/electron-build.yml` runs on Windows runners:

- **Publish a GitHub Release** → builds and attaches both `.exe` files to
  the release automatically.
- **Push a `v*` tag** → same, creating the release if needed.
- **Manual run** (Actions tab) → download from the run's Artifacts section.

Set the repository variable `VITE_API_BASE_URL` first (Settings → Secrets
and variables → Actions → Variables). It is baked into the frontend bundle
at build time; without it the packaged app launches but sign-in/chat calls
have no API to reach.

## Desktop-specific notes

- **Routing:** packaged builds load from `file://`, where history-API routes
  don't resolve. `src/App.tsx` detects this and switches to `HashRouter`
  automatically; the web deployment keeps clean URLs.
- **API origin:** `file://` has origin `null`, so `src/lib/api-url.ts` uses
  `VITE_API_BASE_URL` in packaged builds (and the page origin on the web).
- **Server-side requirements:** `NITRO_CORS_ORIGINS` must include the
  packaged app's origin (`file://` sends `Origin: null` — allow-list `null`
  only if you accept the risk, or better, serve the API with credentials
  allowed for the exact deployed web origin and treat the desktop app as a
  first-party client). Neon Auth trusted origins should include the same.
- **Microphone/voice:** Chromium in Electron supports `getUserMedia` and
  `MediaRecorder`; the local Whisper model runs in the renderer as on web.
- **YouTube embeds:** the `youtube-nocookie` iframe works in Electron;
  external links open in the default browser via `shell.openExternal`.

## Code signing

Unsigned installers trigger Windows SmartScreen ("More info → Run anyway").
For public distribution, sign with an Authenticode certificate; electron-builder
picks it up via `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` environment variables.
Optional for personal/internal use.

## Tauri vs Electron

Both shells are kept in the repo. Tauri produces a smaller binary (~10 MB,
uses the system WebView2) but needs a Rust toolchain. Electron bundles its
own Chromium (~150–200 MB installer) but needs only Node — simpler CI and
identical rendering everywhere. Pick whichever release channel you prefer;
don't attach both to the same release unless you label them clearly.
