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
- `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/J.A.R.V.I.S._1.0.0_x64-setup.exe` — NSIS setup
- `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/msi/J.A.R.V.I.S._1.0.0_x64_en-US.msi` — MSI installer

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

## Code signing (recommended for distribution)

Unsigned installers trigger Windows SmartScreen warnings. For public release,
sign the `.exe`, setup, and MSI with an Authenticode certificate (EV or OV).
Tauri reads signing credentials from environment variables such as
`TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` for updater
artifacts, and a standard `signtool` certificate for the binaries themselves.
Signing is optional for personal/internal use.
