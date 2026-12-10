import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./globals.css";
import "./reactor.css";
import "./console-polish.css";
import "./console-controls.css";
import "./model-lab.css";
import "./armor-modeler.css";

createRoot(document.getElementById("root")!).render(<App />);
