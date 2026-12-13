import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Frontend-only build for the Tauri desktop shell. The main vite.config.ts
// registers the Nitro server plugin (needed for the web deployment), but the
// packaged app must emit a plain static bundle into dist/ — the desktop app
// talks to the deployed API via VITE_API_BASE_URL instead of serving routes.
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
