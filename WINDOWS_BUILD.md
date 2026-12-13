# Windows executable & installer build

J.A.R.V.I.S. ships as a Tauri 2 desktop app. On Windows the bundle targets are
**NSIS** (per-user setup `.exe`) and **MSI**, producing both a standalone
`J.A.R.V.I.S..exe` and installers under `src-tauri/target/release/bundle/`.

## Prerequisites (on the Windows build machine)

- Node.js 20+ and pnpm
- Rust toolchain with the MSVC target: `rustup target add x86_64-pc-windows-msvc`
- Microsoft C++ Build Tools (MSVC v143) and the Windows 10/11 SDK
- WebView2 runtime on end-user machines (the installer downloads the bootstrapper
  automatically when it is missing)

## Build commands

```powershell
pnpm install
pnpm tauri:build:windows
```

Outputs:

- `src-tauri/target/x86_64-pc-windows-msvc/release/J.A.R.V.I.S..exe` — portable executable
- `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/J.A.R.V.I.S._1.2.0_x64-setup.exe` — NSIS setup
- `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/msi/J.A.R.V.I.S._1.2.0_x64_en-US.msi` — MSI installer

The desktop frontend is built with `vite.tauri.config.ts` (frontend-only, no
Nitro server plugin) via the `build:tauri` script, emitting a static bundle
into `dist/` that Tauri packages. The web deployment keeps using the main
`vite.config.ts`.

## The app still needs the deployed API

The desktop shell is only the interface. Sign-in, chat history, AI responses,
YouTube search, and the owner security console all call the Nitro/Neon backend,
so the API origin must be baked in at build time:

```powershell
$env:VITE_API_BASE_URL = "https://your-deployed-api.example.com"
pnpm tauri:build:windows
```

Server-side requirements for the packaged app to work:

- `NITRO_CORS_ORIGINS` must include the exact native origin(s) the WebView sends
  (Tauri desktop origin is `http://tauri.localhost`).
- Neon Auth trusted origins must include the same origin(s).
- `JARVIS_OWNER_EMAIL` must be set to the verified owner email (see
  `SECURITY.md`). Without it, the owner console stays locked for everyone.

Without `VITE_API_BASE_URL`, the packaged app launches but sign-in and chat
requests have nowhere to go.

## Automated builds (GitHub Actions)

`.github/workflows/windows-build.yml` builds the NSIS setup and MSI on a
Windows runner. Two ways to use it:

- **Manual run:** Actions tab → "Build Windows installer" → "Run workflow".
  Download the installers from the finished run's Artifacts section.
- **Release with `.exe` attached (recommended):** create and publish a
  GitHub Release from the web UI (any tag name works). Publishing triggers
  the workflow, which builds and attaches the setup `.exe`, the `.msi`, and
  the portable `.exe` to that release automatically — they appear under
  Assets next to GitHub's automatic source downloads. The first build takes
  a while (Rust compile); later builds reuse the cache.
- **Tag push:** pushing a `v*` tag (e.g. `git tag v1.0.1 && git push origin
  v1.0.1`) does the same and creates the release if needed.

  Note: GitHub's automatic "Source code (zip/tar.gz)" assets are just a
  snapshot of the repo — they are not the app. The downloadable installer is
  the `*-setup.exe` asset the workflow attaches.

Set the repository variable `VITE_API_BASE_URL` (Settings → Secrets and
variables → Actions → Variables) to your deployed API origin first — it is
baked into the frontend bundle at build time. Without it, the packaged app
launches but cannot sign in or chat.

## Code signing (recommended for distribution)

Unsigned installers trigger Windows SmartScreen warnings. For public release,
sign the `.exe`, setup, and MSI with an Authenticode certificate (EV or OV).
Tauri reads signing credentials from environment variables such as
`TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` for updater
artifacts, and a standard `signtool` certificate for the binaries themselves.
Signing is optional for personal/internal use.
