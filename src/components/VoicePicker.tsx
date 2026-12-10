import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { Volume2, X } from "lucide-react";

export default function VoicePicker() {
  const location = useLocation();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selected, setSelected] = useState(() => localStorage.getItem("jarvis-voice") || "");
  const [open, setOpen] = useState(false);
  const orderedVoices = useMemo(() => [...voices].sort((a, b) => {
    const aBritish = /^en-GB/i.test(a.lang) ? 0 : 1;
    const bBritish = /^en-GB/i.test(b.lang) ? 0 : 1;
    return aBritish - bBritish || a.name.localeCompare(b.name);
  }), [voices]);

  useEffect(() => {
    const refresh = () => setVoices(window.speechSynthesis.getVoices());
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", refresh);
  }, []);

  if (location.pathname !== "/") return null;

  const preview = () => {
    const utterance = new SpeechSynthesisUtterance("Good evening, sir. I am online and at your service.");
    utterance.lang = "en-GB";
    utterance.rate = .91;
    utterance.pitch = .84;
    const voice = voices.find((item) => item.voiceURI === selected) || voices.find((item) => /^en-GB/i.test(item.lang));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="voice-profile">
      {open && <section className="voice-profile-panel" aria-label="Voice settings">
        <div className="voice-profile-heading"><div><span>VOICE PROFILE</span><small>AVAILABLE ON THIS DEVICE</small></div><button aria-label="Close voice settings" onClick={() => setOpen(false)}><X size={15}/></button></div>
        {orderedVoices.length ? <select value={selected} onChange={(event) => {
          setSelected(event.target.value);
          localStorage.setItem("jarvis-voice", event.target.value);
        }}>
          <option value="">Automatic British English voice</option>
          {orderedVoices.map((voice) => <option value={voice.voiceURI} key={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
        </select> : <p>Your browser has not provided any speech voices.</p>}
        <button className="voice-preview" onClick={preview} disabled={!voices.length}><Volume2 size={14}/> PREVIEW VOICE</button>
        <small>Voices are supplied by your browser or operating system. No paid service is used.</small>
      </section>}
      <button className="voice-profile-toggle" onClick={() => setOpen((value) => !value)}><Volume2 size={14}/> VOICE</button>
    </div>
  );
}
