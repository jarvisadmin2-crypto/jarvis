# Standalone app builds

The project now has a Tauri 2 shell for Windows, macOS, Linux, and Android. Desktop builds use the `tauri:dev` and `tauri:build` package scripts; Android has matching `tauri:android:*` scripts. Tauri build prerequisites are the Rust toolchain for desktop, plus Android Studio/SDK/NDK and Java for Android.

The microphone button records audio inside the app and runs the Whisper Tiny English model locally through Transformers.js. The first transcription downloads the model; later transcription runs on-device from the local model cache. Microphone recording and model inference do not send audio to a speech-recognition service.

## API connection required

The GitHub repository is source code, not a running API. Sign-in, session history, and J.A.R.V.I.S. responses still use the Nitro/Neon API, so a packaged app needs the deployed API origin at build time via `VITE_API_BASE_URL`. The API server must allow the exact native origins in `NITRO_CORS_ORIGINS`, and Neon Auth must trust those origins. `.env.native.example` shows the configuration shape; it intentionally contains no real endpoint.

Without a deployed API origin, the native shell can launch but account sign-in and chat requests cannot reach the backend. Weather lookups and local transcription are separate from that API.
