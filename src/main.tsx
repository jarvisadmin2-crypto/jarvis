import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./globals.css";
import "./reactor.css";
import "./console-polish.css";
import "./console-controls.css";
import "./model-lab.css";
import "./scientific-theme.css";
import "./conversation-theme.css";
import "./music-library.css";
import "./music-player.css";
import "./music-preview.css";
import "./voice-feedback.css";
import "./owner-dashboard.css";

createRoot(document.getElementById("root")!).render(<App />);
