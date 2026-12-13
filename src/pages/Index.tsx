import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Eye, History, Mic, Plus, Send, Shield, ShieldCheck, Volume2, X, ChevronRight, Trash2, Power, Radio } from "lucide-react";
import { authClient, useAuthSession } from "@/lib/auth-client";
import ModelViewer from "@/components/ModelViewer";
import WeatherWidget from "@/components/WeatherWidget";

type Session = { id: string; title: string; topic: string; last_message: string; message_count: number };
type Message = { role: string; content: string; topic: string; formula?: string };
const prompts = ["Explain how a black hole forms", "Calculate escape velocity from Earth", "Design a practical lunar habitat", "Summarise the fall of the Roman Republic"];
export default function Index() {
  const { data, isPending } = useAuthSession();
  const user = data?.user;
  const [boot, setBoot] = useState(true);
  const [section, setSection] = useState("COMMAND");
  const [drawer, setDrawer] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [vision, setVision] = useState(false);
  const [hud, setHud] = useState(true);
  const [hudLabels, setHudLabels] = useState(true);
  const [speak, setSpeak] = useState(true);
  const [left, setLeft] = useState(false);

  useEffect(() => { const t = setTimeout(() => setBoot(false), 1700); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!user) return;
    fetch("/api/sessions").then(r => r.json()).then(async rows => {
      setSessions(rows);
      if (rows.length) {
        setSession(rows[0]);
        setMessages(await fetch(`/api/messages/${rows[0].id}`).then(x => x.json()));
      }
    }).catch(() => { });
  }, [user]);
  useEffect(() => {
    const b = () => setLeft(true);
    const f = () => setLeft(false);
    window.addEventListener("blur", b);
    window.addEventListener("focus", f);
    return () => { window.removeEventListener("blur", b); window.removeEventListener("focus", f); };
  }, []);
  useEffect(() => {
    if (left && hud) { document.body.classList.add("hud-away"); } else { document.body.classList.remove("hud-away"); }
    return () => document.body.classList.remove("hud-away");
  }, [left, hud, hudLabels]);

  async function newSession() {
    const row = await fetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "New session" }) }).then(r => r.json());
    setSessions(s => [row, ...s]);
    setSession(row);
    setMessages([]);
    setDrawer(false);
    setSection("COMMAND");
  }

  async function send(question = input) {
    if (!question.trim()) return;
    let active = session;
    if (!active) {
      active = await fetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "New session" }) }).then(r => r.json());
      setSession(active);
      setSessions(s => [active!, ...s]);
    }
    setInput("");
    setMessages(m => [...m, { role: "user", content: question, topic: "" }]);
    setThinking(true);
    try {
      const result = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId: active.id, question, vision }) }).then(r => r.json());
      setMessages(m => [...m, { role: "assistant", content: result.content, topic: result.topic, formula: result.formula }]);
      setSessions(await fetch("/api/sessions").then(r => r.json()));
      if (speak) {
        const utterance = new SpeechSynthesisUtterance(result.content);
        utterance.lang = "en-GB";
        utterance.rate = Number(localStorage.getItem("jarvis-voice-rate") || ".89");
        utterance.pitch = Number(localStorage.getItem("jarvis-voice-pitch") || ".98");
        const voices = speechSynthesis.getVoices();
        const selected = localStorage.getItem("jarvis-voice");
        const british = voices.find(v => v.voiceURI === selected) || voices.find(v => /microsoft george/i.test(v.name)) || voices.find(v => /^en-GB/i.test(v.lang));
        if (british) utterance.voice = british;
        speechSynthesis.speak(utterance);
      }
    } catch {
      setMessages(m => [...m, { role: "assistant", content: "The command link is unavailable, sir. I shall preserve your enquiry until the connection is restored.", topic: "SYSTEM", formula: "CONNECTION STATUS: OFFLINE" }]);
    } finally {
      setThinking(false);
    }
  }

  function voice() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { alert("Live speech recognition is unavailable in this browser."); return; }
    const rec = new Recognition();
    rec.lang = "en-GB";
    rec.interimResults = true;
    rec.onstart = () => setSpeaking(true);
    rec.onresult = e => {
      const text = Array.from(e.results).map(x => x[0].transcript).join("");
      setInput(text);
      if (e.results[e.results.length - 1].isFinal) {
        setInput("");
        if (/new session/i.test(text)) void newSession();
        else void send(text);
      }
    };
    rec.onend = () => setSpeaking(false);
    rec.start();
  }

  async function capture() {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      await createImageBitmap(await new (window.ImageCapture!)(track).grabFrame());
      setVision(true);
      track.stop();
      setInput("Describe the visible screen.");
    } catch { setVision(false); }
  }

  async function clearHistory() {
    await Promise.all(sessions.map(s => fetch(`/api/sessions/${s.id}`, { method: "DELETE" })));
    setSessions([]);
    setSession(null);
    setMessages([]);
    setDrawer(false);
  }

  if (isPending || boot) return (
    <div className="boot">
      <div className="boot-logo">J<span>.</span>A<span>.</span>R<span>.</span>V<span>.</span>I<span>.</span>S<span>.</span></div>
      <div className="boot-lines">
        <p>INITIALISING NEURAL CORE <b>OK</b></p>
        <p>AUTHENTICATING OPERATOR <b>{isPending ? "WAIT" : "SECURE"}</b></p>
        <p>ESTABLISHING UPLINK <b>OK</b></p>
        <p>CALIBRATING HOLOGRAPHIC ARRAY <b>OK</b></p>
      </div>
      <div className="boot-bar"><i /></div>
    </div>
  );

  if (!user) return (
    <div className="gate">
      <div className="gate-emblem"><div /><div /><span>⌘</span></div>
      <p>LEGALLY DISTINGUISHED INDUSTRIES // INTELLIGENCE</p>
      <h1>J.A.R.V.I.S.</h1>
      <span>JUST A RATHER VERY INTELLIGENT SYSTEM</span>
      <div className="gate-actions">
        <Link to="/auth/sign-in">OPERATOR SIGN IN <ChevronRight size={15} /></Link>
        <Link className="secondary" to="/auth/sign-up">CREATE OPERATOR ACCOUNT <ChevronRight size={15} /></Link>
      </div>
      <small>SECURE NEON AUTHENTICATION REQUIRED</small>
    </div>
  );

  const latest = [...messages].reverse().find(m => m.role === "assistant");

  return (
    <div className="jarvis">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon"><div /></div>
          <div><b>J.A.R.V.I.S.</b><small>LEGALLY DISTINGUISHED INDUSTRIES <i /> AI DIVISION</small></div>
        </div>
        <nav>{["COMMAND", "WEATHER", "SETTINGS"].map(name => (
          <button className={section === name ? "active" : ""} onClick={() => setSection(name)} key={name}>{name}</button>
        ))}</nav>
        <div className="top-status"><span className="live-dot" /> SYSTEM ONLINE <button onClick={() => authClient.signOut({})}><Power size={15} /></button></div>
      </header>
      <main className="workspace">
        <aside className="rail left-rail">
          <div className="rail-label">SYSTEMS <span>01—04</span></div>
          <div className="rail-status"><Activity /><div><b>NEURAL CORE</b><span>OPTIMAL · 98.7%</span></div></div>
          <div className="rail-status"><Radio /><div><b>UPLINK</b><span>ENCRYPTED</span></div></div>
          <div className="rail-status"><ShieldCheck /><div><b>SECURITY</b><span>AUTHORISED</span></div></div>
          <div className="rail-sep" />
          <p className="rail-label">OPERATOR</p>
          <div className="operator"><span>{user.name?.slice(0, 1) || "O"}</span><div><b>{user.name || "Operator"}</b><small>LEVEL 07 / CLEARED</small></div></div>
          <button className="rail-action" onClick={() => setDrawer(true)}><History size={14} /> SESSION ARCHIVE <span>{sessions.length.toString().padStart(2, "0")}</span></button>
        </aside>
        <section className="main-panel">
          <div className="panel-heading">
            <div>
              <p>{section} INTERFACE <span>// SECURE CHANNEL</span></p>
              <h1>{section === "COMMAND" ? `Good evening, ${user.name?.split(" ")[0] || "sir"}.` : section === "WEATHER" ? "Weather." : "Settings."}</h1>
            </div>
            <div className="heading-clock"><span>LOCAL TIME</span><b>{new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })}</b></div>
          </div>
          {section === "COMMAND" ? (
            <>
              <div className="command-grid">
                <div className="answer-column">
                  <div className={`answer-card ${thinking ? "thinking" : ""}`}>
                    <div className="card-top">
                      <span><i /> {thinking ? "PROCESSING QUERY" : "LATEST RESPONSE"}</span>
                      <span>{latest?.topic || "AWAITING INPUT"}</span>
                    </div>
                    {latest ? (
                      <>
                        <p className="answer-text">{latest.content}</p>
                        <div className="formula">{latest.formula}</div>
                      </>
                    ) : (
                      <p className="empty-answer">Awaiting your instruction.<br /><span>My systems are at your disposal.</span></p>
                    )}
                    <div className="card-foot"><span>JARVIS / RESPONSE SYNTHESIS</span><span>EN-GB <Volume2 size={12} /></span></div>
                  </div>
                  <div className="suggestions"><span>QUICK INQUIRIES</span>{prompts.map(p => (
                    <button key={p} onClick={() => void send(p)}>{p}<ChevronRight size={12} /></button>
                  ))}</div>
                </div>
                <div className="reactor-column">
                  <div className={`reactor ${thinking ? "spin" : ""}`}>
                    <div className="reactor-ring r1" />
                    <div className="reactor-ring r2" />
                    <div className="reactor-ring r3" />
                    <div className="reactor-core" />
                    <div className="reactor-label">{thinking ? "ANALYSING" : "STANDBY"}</div>
                  </div>
                  <div className="model-caption">INTERACTIVE RESPONSE MODEL</div>
                  <ModelViewer />
                </div>
              </div>
              <div className="input-dock">
                <div className="input-tools">
                  <button className={`voice-button ${speaking ? "recording" : ""}`} onClick={voice}><Mic size={20} /></button>
                  <button className={`vision-button ${vision ? "selected" : ""}`} onClick={() => void capture()}><Eye size={17} /><span>SCREEN VISION</span></button>
                </div>
                <div className="input-wrap">
                  <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder={speaking ? "Listening…" : "Transmit a command to the system…"} />
                  <button onClick={() => void send()} disabled={thinking}><Send size={17} /></button>
                </div>
                <span className="input-hint">{speaking ? "LISTENING · LIVE TRANSCRIPTION" : "ENTER TO TRANSMIT · SHIFT + ENTER FOR NEW LINE"}</span>
              </div>
            </>
          ) : section === "WEATHER" ? (
            <div className="weather-page">
              <div className="weather-header-bar">
                <h2>WEATHER</h2>
                <span>ENVIRONMENTAL CONDITIONS</span>
              </div>
              <WeatherWidget />
            </div>
          ) : (
            <div className="settings-card">
              <h3>INTERFACE <span>DISPLAY & BEHAVIOUR</span></h3>
              {[
                ["Background HUD", hud, setHud],
                ["HUD annotations", hudLabels, setHudLabels],
                ["Spoken responses", speak, setSpeak]
              ].map(([title, value, setter]) => (
                <label className="setting-row" key={title as string}>
                  <span><b>{title as string}</b><small>Control your command interface behaviour</small></span>
                  <input type="checkbox" checked={value as boolean} onChange={e => (setter as (v: boolean) => void)(e.target.checked)} />
                </label>
              ))}
              <button className="signout" onClick={() => authClient.signOut({})}>SIGN OUT <Power size={15} /></button>
            </div>
          )}
        </section>
        <aside className="rail right-rail">
          <div className="rail-label">TELEMETRY <span>LIVE</span></div>
          {[
            ["PROCESSING LOAD", "23.8", "%", "24%"],
            ["MEMORY ALLOCATION", "4.2", " GB", "41%"],
            ["NETWORK LATENCY", "18", " MS", "16%"]
          ].map(([label, value, unit, width]) => (
            <div className="telemetry" key={label}>
              <small>{label}</small><b>{value}<span>{unit}</span></b>
              <div><i style={{ width }} /></div>
            </div>
          ))}
          <div className="rail-sep" />
          <div className="rail-label">ACTIVE SERVICES</div>
          {["REASONING ENGINE", "VOICE SYNTHESIS", "VISUAL ANALYSIS", "MODEL RENDERER"].map(x => (
            <div className="service" key={x}><span className="live-dot" /><span>{x}</span><b>READY</b></div>
          ))}
          <div className="rail-bottom"><Shield size={14} /> ALL SYSTEMS NOMINAL<br /><span>LAST DIAGNOSTIC 00:00:02 AGO</span></div>
        </aside>
      </main>
      <footer className="footerbar">
        <span>J.A.R.V.I.S. v4.2.1 <i /> LEGALLY DISTINGUISHED INDUSTRIES</span>
        <span>CONNECTION SECURE <i /> SESSION {session?.id.slice(0, 8).toUpperCase() || "—"}</span>
        <span>OPERATOR: {user.name?.toUpperCase()}</span>
      </footer>
      {drawer && (
        <div className="drawer-backdrop" onClick={() => setDrawer(false)}>
          <aside className="history-drawer" onClick={e => e.stopPropagation()}>
            <div><span>ARCHIVE / {sessions.length.toString().padStart(2, "0")}</span><button onClick={() => setDrawer(false)}><X /></button></div>
            <h2>Session history</h2>
            <button className="new-session" onClick={() => void newSession()}><Plus size={16} /> NEW SESSION</button>
            <div className="history-list">
              {sessions.map(s => (
                <button key={s.id} onClick={async () => {
                  setSession(s);
                  setMessages(await fetch(`/api/messages/${s.id}`).then(r => r.json()));
                  setDrawer(false);
                }}>
                  <span>{s.topic}</span><b>{s.title}</b><small>{s.last_message}</small>
                </button>
              ))}
            </div>
            <button className="clear-history" onClick={() => void clearHistory()}><Trash2 size={14} /> CLEAR ALL HISTORY</button>
          </aside>
        </div>
      )}
    </div>
  );
}

declare global { interface Window { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition; } }
interface SpeechRecognition extends EventTarget { lang: string; interimResults: boolean; onstart: (() => void) | null; onresult: ((e: SpeechRecognitionEvent) => void) | null; onend: (() => void) | null; start(): void }
interface SpeechRecognitionEvent extends Event { results: SpeechRecognitionResultList }
declare global { interface Window { ImageCapture?: new (track: MediaStreamTrack) => { grabFrame(): Promise<ImageBitmap> } } }
