import { ExternalLink } from "lucide-react";
import "@/modly3d.css";

const MODLY_URL = "https://modly3d.app";

export default function ArmorModeler() {
  return (
    <section className="modly-shell" aria-label="Modly3D model workspace">
      <header className="modly-header">
        <div>
          <span className="modly-eyebrow">EXTERNAL 3D WORKSPACE</span>
          <h2>Modly3D</h2>
        </div>
        <a href={MODLY_URL} target="_blank" rel="noreferrer noopener">
          OPEN IN NEW TAB <ExternalLink size={14} />
        </a>
      </header>
      <iframe
        className="modly-frame"
        src={MODLY_URL}
        title="Modly3D modeling workspace"
        allow="fullscreen; clipboard-read; clipboard-write"
        allowFullScreen
        loading="lazy"
      />
      <p className="modly-note">If the workspace does not appear here, open Modly3D in a new tab. Some sites restrict embedded views.</p>
    </section>
  );
}
