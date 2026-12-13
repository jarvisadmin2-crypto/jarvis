import { FormEvent, useEffect, useRef, useState } from "react";
import { pipeline } from "@huggingface/transformers";
import { Link } from "react-router-dom";
import { Activity, Eye, History, Mic, Plus, Send, Shield, ShieldCheck, Volume2, X, ChevronRight, Trash2, Power, Radio, MessageCircle } from "lucide-react";
import { apiFetch } from "@/lib/api-url";
import { authClient, useAuthSession } from "@/lib/auth-client";
import ModelViewer from "@/components/ModelViewer";
import WeatherWidget from "@/components/WeatherWidget";
import MusicLibrary from "@/components/MusicLibrary";

type Session = { id: string; title: string; topic: string; last_message: string; message_count: number };
type Message = { role: string; content: string; topic: string; formula?: string };
const prompts = ["Explain how a black hole forms", "Calculate escape velocity from Earth", "Design a practical lunar habitat", "Summarise the fall of the Roman Republic"];
type LocalSpeechRecognizer = (audio: string) => Promise<string | { text: string }>;
let localSpeechModel: Promise<LocalSpeechRecognizer> | null = null;

async function transcribeLocally(audio: Blob, onProgress: (status: string) => void) {
  if (!localSpeechModel) {
    localSpeechModel = pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny.en", {
      progress_callback: (event: { status?: string; progress?: number }) => {
        if (event.status === "progress" && typeof event.progress === "number") onProgress(`Downloading speech model · ${Math.round(event.progress)}%`);
        else if (event.status === "done") onProgress("Preparing local speech model…");
      },
    }) as unknown as Promise<LocalSpeechRecognizer>;
  }
  const audioUrl = URL.createObjectURL(audio);
  try {
    const transcriber = await localSpeechModel;
    const result = await transcriber(audioUrl);
    return typeof result === "string" ? result : result.text;
  } catch (error) {
    localSpeechModel = null;
    throw error;
  } finally {
    URL.revokeObjectURL(audioUrl);
  }
}

function correctVoiceTranscript(text: string) {
  return text.replace(/\b(?:jovaus|jarvus|jovis)\b/gi, "Jarvis");
}

function inferDelivery(text: string) {
  const message = text.toLowerCase();
  if (/\b(urgent|emergency|help me|right now|asap|danger|critical)\b/.test(message)) return { rate: 1.02, pitch: 1.03 };
  if (/\b(sad|upset|worried|scared|anxious|overwhelmed|sorry|bad day|feeling down)\b/.test(message)) return { rate: 0.82, pitch: 0.9 };
  if (/\b(amazing|excited|fantastic|brilliant|wonderful|great news|thrilled)\b/.test(message) || /[!]{2,}/.test(text)) return { rate: 0.98, pitch: 1.06 };
  return { rate: 0.89, pitch: 0.98 };
}

export default function Index() {
  const { data, isPending } = useAuthSession();
  const user = data?.user;
  const [boot, setBoot] = useState(true);
  const [section, setSection] = useState(() => new URLSearchParams(window.location.search).has("musicVideo") ? "MUSIC" : "COMMAND");
  const [drawer, setDrawer] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [musicRequest, setMusicRequest] = useState({ query: "", key: 0 });
  const [input, setInput] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [vision, setVision] = useState(false);
  const [hud, setHud] = useState(true);
  const [hudLabels, setHudLabels] = useState(true);
  const [speak, setSpeak] = useState(true);
  const [drMode, setDrMode] = useState(() => localStorage.getItem("jarvis-dr-mode") === "true");
  const [therapistMode, setTherapistMode] = useState(() => localStorage.getItem("jarvis-therapist-mode") === "true");
  const [left, setLeft] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [reportCategory, setReportCategory] = useState("account");
  const [reportDescription, setReportDescription] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");
  const [reportSent, setReportSent] = useState(false);

  useEffect(() => { const t = setTimeout(() => setBoot(false), 1700); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!user) { setIsOwner(false); return; }
    let cancelled = false;
    apiFetch("/api/admin/status")
      .then(r => r.json())
      .then(status => { if (!cancelled) setIsOwner(status?.isOwner === true); })
      .catch(() => { if (!cancelled) setIsOwner(false); });
    return () => { cancelled = true; };
  }, [user]);
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);
  useEffect(() => {
    if (chatOpen) {
      inputRef.current?.focus();
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [chatOpen, messages, thinking]);
  useEffect(() => {
    if (!user) return;
    apiFetch("/api/sessions").then(r => r.json()).then(async rows => {
      setSessions(rows);
      if (rows.length) {
        setSession(rows[0]);
        setMessages(await apiFetch(`/api/messages/${rows[0].id}`).then(x => x.json()));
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
    if (left && hud && section !== "MUSIC") { document.body.classList.add("hud-away"); } else { document.body.classList.remove("hud-away"); }
    return () => document.body.classList.remove("hud-away");
  }, [left, hud, hudLabels, section]);

  function updateDrMode(enabled: boolean) {
    setDrMode(enabled);
    localStorage.setItem("jarvis-dr-mode", String(enabled));
  }

  function updateTherapistMode(enabled: boolean) {
    setTherapistMode(enabled);
    localStorage.setItem("jarvis-therapist-mode", String(enabled));
  }

  async function newSession() {
    const row = await apiFetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "New session" }) }).then(r => r.json());
    setSessions(s => [row, ...s]);
    setSession(row);
    setMessages([]);
    setChatOpen(false);
    setDrawer(false);
    setSection("COMMAND");
  }

  async function send(question = input) {
    if (!question.trim()) return;
    const musicMatch = question.trim().match(/^(?:(?:hey\s+)?jarvis[, ]*)?(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:play|put on|listen to|queue up)\s+(.+)$/i);
    if (musicMatch) {
      const title = musicMatch[1].replace(/\s+(?:on|from)\s+youtube[?.!]*$/i, "").trim();
      setInput("");
      setMusicRequest(request => ({ query: title, key: request.key + 1 }));
      setSection("MUSIC");
      return;
    }
    let active = session;
    if (!active) {
      active = await apiFetch("/api/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "New session" }) }).then(r => r.json());
      setSession(active);
      setSessions(s => [active!, ...s]);
    }
    setInput("");
    setMessages(m => [...m, { role: "user", content: question, topic: "" }]);
    setThinking(true);
    try {
      const response = await apiFetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId: active.id, question, vision, drMode, therapistMode }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.statusMessage || result.message || "The reasoning service could not complete that request.");
      setMessages(m => [...m, { role: "assistant", content: result.content, topic: result.topic, formula: result.formula }]);
      setSessions(await apiFetch("/api/sessions").then(r => r.json()));
      if (speak && "speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(result.content);
        const baseRate = Number(localStorage.getItem("jarvis-voice-rate") || ".89");
        const basePitch = Number(localStorage.getItem("jarvis-voice-pitch") || ".98");
        const delivery = inferDelivery(question);
        utterance.lang = "en-GB";
        utterance.rate = Math.min(1.15, Math.max(0.75, baseRate + delivery.rate - 0.89));
        utterance.pitch = Math.min(1.2, Math.max(0.75, basePitch + delivery.pitch - 0.98));
        const voices = speechSynthesis.getVoices();
        const selected = localStorage.getItem("jarvis-voice");
        const british = voices.find(v => v.voiceURI === selected) || voices.find(v => /microsoft george/i.test(v.name)) || voices.find(v => /^en-GB/i.test(v.lang));
        if (british) utterance.voice = british;
        speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "The reasoning service could not complete that request.";
      setMessages(m => [...m, { role: "assistant", content: `I couldn't complete that analysis: ${reason}`, topic: "SYSTEM", formula: "REASONING SERVICE / UNAVAILABLE" }]);
    } finally {
      setThinking(false);
    }
  }

  async function voice() {
    if (recorderRef.current) {
      recorderRef.current.stop();
      setSpeaking(false);
      setTranscribing(true);
      setVoiceStatus("Transcribing on this device…");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setVoiceStatus("This device does not support in-app microphone recording.");
      return;
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      streamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        const audio = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        audioChunksRef.current = [];
        if (!audio.size) {
          setTranscribing(false);
          setVoiceStatus("No audio was recorded. Tap the microphone and try again.");
          return;
        }
        try {
          const text = correctVoiceTranscript((await transcribeLocally(audio, setVoiceStatus)).trim());
          if (!text) {
            setVoiceStatus("No speech was detected. Tap the microphone and try again.");
            return;
          }
          setInput(text);
          setVoiceStatus("Transcript ready — review it, then press send.");
        } catch {
          setVoiceStatus("Could not load or run the local speech model. Check internet once to download it, then try again.");
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      setSpeaking(true);
      setVoiceStatus("Recording — tap the microphone again when you’re done.");
    } catch (error) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      const name = error instanceof DOMException ? error.name : "";
      setVoiceStatus(name === "NotAllowedError"
        ? "Microphone permission is required. Allow access in app settings and try again."
        : "Could not open the microphone. Check that one is connected and enabled.");
    }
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

  async function submitSafetyReport(event: FormEvent) {
    event.preventDefault();
    setReportBusy(true);
    setReportError("");
    setReportSent(false);
    try {
      const response = await apiFetch("/api/safety-reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ category: reportCategory, description: reportDescription.trim() }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.statusMessage || result?.message || "The report could not be sent.");
      setReportDescription("");
      setReportSent(true);
    } catch (error) {
      setReportError(error instanceof Error ? error.message : "The report could not be sent.");
    } finally {
      setReportBusy(false);
    }
  }

  async function clearHistory() {
    if (!window.confirm("Clear all chat logs and session history? This cannot be undone.")) return;
    await Promise.all(sessions.map(s => apiFetch(`/api/sessions/${s.id}`, { method: "DELETE" })));
    setSessions([]);
    setSession(null);
    setMessages([]);
    setChatOpen(false);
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
        <nav>{["COMMAND", "WEATHER", "MUSIC", "SETTINGS"].map(name => (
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
              <h1>{section === "COMMAND" ? `Good evening, ${user.name?.split(" ")[0] || "sir"}.` : section === "WEATHER" ? "Weather." : section === "MUSIC" ? "Music." : "Settings."}</h1>
            </div>
            <div className="heading-clock"><span>LOCAL TIME</span><b>{new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })}</b></div>
          </div>
          <MusicLibrary requestQuery={musicRequest} compact={section !== "MUSIC"} />
          {section === "MUSIC" ? null : section === "COMMAND" ? (
            <>
              <div className="command-grid">
                <div className="answer-column">
                  {!chatOpen ? <div className={`answer-card ${thinking ? "thinking" : ""}`}>
                    <div className="card-top">
                      <span><i /> {thinking ? "PROCESSING QUERY" : "LATEST RESPONSE"}</span>
                      <span>{latest?.topic || "AWAITING INPUT"}</span>
                    </div>
                    {thinking && <div className="response-thinking" role="status"><span /><b>Analysing your request</b><small>Checking context and preparing a concise answer…</small></div>}
                    {latest ? (
                      <>
                        <p className="answer-text">{latest.content}</p>
                        <div className="formula">{latest.formula}</div>
                      </>
                    ) : (
                      <p className="empty-answer">Awaiting your instruction.<br /><span>My systems are at your disposal.</span></p>
                    )}
                    <div className="card-foot"><span>JARVIS / RESPONSE SYNTHESIS</span><span>EN-GB <Volume2 size={12} /></span></div>
                  </div> : (
                    <section className="conversation-panel" aria-label="Current conversation">
                      <header><div><span>CONTINUING SESSION</span><small>{session?.title || "CURRENT SESSION"}</small></div><div className="conversation-actions"><button className="clear-chat-logs" onClick={() => void clearHistory()}><Trash2 size={13} /> CLEAR CHAT LOGS</button><button onClick={() => setChatOpen(false)}>LATEST RESPONSE <X size={14} /></button></div></header>
                      <div className="conversation-thread">
                        {messages.map((message, index) => (
                          <article className={`conversation-message ${message.role === "assistant" ? "assistant" : "operator"}`} key={`${index}-${message.role}`}>
                            <b>{message.role === "assistant" ? "J.A.R.V.I.S." : "YOU"}</b>
                            <p>{message.content}</p>
                            {message.formula && <small>{message.formula}</small>}
                          </article>
                        ))}
                        {thinking && <div className="conversation-wait" role="status">J.A.R.V.I.S. is thinking…</div>}
                        <div ref={chatEndRef} />
                      </div>
                      <p className="conversation-hint">Your messages stay together in this session. Send a follow-up below to continue.</p>
                    </section>
                  )}
                  {latest && !chatOpen && <button className="continue-chat-button" onClick={() => setChatOpen(true)}><MessageCircle size={16} /> CONTINUE CHAT <span>{messages.filter(message => message.role === "user").length} MESSAGES</span></button>}
                  {!chatOpen && <div className="suggestions"><span>QUICK INQUIRIES</span>{prompts.map(p => (
                    <button key={p} onClick={() => void send(p)}>{p}<ChevronRight size={12} /></button>
                  ))}</div>}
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
                  <button className={`voice-button ${speaking ? "recording" : ""}`} onClick={voice} disabled={transcribing} aria-label={speaking ? "Stop recording and transcribe" : "Start voice recording"} aria-pressed={speaking} title={speaking ? "Stop recording and transcribe" : transcribing ? "Transcribing locally…" : "Start voice recording"}><Mic size={20} /></button>
                  <button className={`vision-button ${vision ? "selected" : ""}`} onClick={() => void capture()}><Eye size={17} /><span>SCREEN VISION</span></button>
                </div>
                <div className="input-wrap">
                  <textarea ref={inputRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder={speaking ? "Listening…" : chatOpen ? "Share what’s on your mind or ask a follow-up…" : "Transmit a command to the system…"} />
                  <button onClick={() => void send()} disabled={thinking}><Send size={17} /></button>
                </div>
                {voiceStatus && <span className={`voice-status ${speaking || transcribing ? "active" : ""}`} role="status">{voiceStatus}</span>}
                <span className="input-hint">{speaking ? "RECORDING · TAP MIC TO TRANSCRIBE" : transcribing ? "LOCAL MODEL · TRANSCRIBING AUDIO" : "ENTER TO TRANSMIT · SHIFT + ENTER FOR NEW LINE"}</span>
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
                ["Spoken responses", speak, setSpeak],
                ["Dr mode", drMode, updateDrMode],
                ["Therapist mode", therapistMode, updateTherapistMode]
              ].map(([title, value, setter]) => (
                <label className="setting-row" key={title as string}>
                  <span><b>{title as string}</b><small>{title === "Dr mode" ? "Use clinical terminology and detailed medical explanations" : title === "Therapist mode" ? "Use reflective, evidence-informed mental-health support" : "Control your command interface behaviour"}</small></span>
                  <input type="checkbox" checked={value as boolean} onChange={e => (setter as (v: boolean) => void)(e.target.checked)} />
                </label>
              ))}
              <button className="signout" onClick={() => authClient.signOut({})}>SIGN OUT <Power size={15} /></button>
              {isOwner && <Link className="owner-console-link" to="/admin/security"><Shield size={14} /> OWNER SECURITY CONSOLE</Link>}
              <form className="safety-report-form" onSubmit={submitSafetyReport}>
                <h4>REPORT A SAFETY CONCERN</h4>
                <p>Send a concern about your account or a conversation to the owner. Reports are kept for 90 days. Please do not include passwords, tokens, or other people’s private details.</p>
                <label>
                  CATEGORY
                  <select value={reportCategory} onChange={e => setReportCategory(e.target.value)}>
                    <option value="account">Account security</option>
                    <option value="conversation">Conversation concern</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label>
                  WHAT HAPPENED?
                  <textarea required minLength={10} maxLength={2000} value={reportDescription} onChange={e => setReportDescription(e.target.value)} placeholder="Describe the concern in your own words…" />
                </label>
                {reportError && <p className="safety-report-error" role="alert">{reportError}</p>}
                {reportSent && <p className="safety-report-sent" role="status">Report sent. Thank you — the owner can review it in the security console.</p>}
                <button type="submit" disabled={reportBusy}>{reportBusy ? "SENDING…" : "SEND REPORT"}</button>
              </form>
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
                  setMessages(await apiFetch(`/api/messages/${s.id}`).then(r => r.json()));
                  setDrawer(false);
                }}>
                  <span>{s.topic}</span><b>{s.title}</b><small>{s.last_message}</small>
                </button>
              ))}
            </div>
            <button className="clear-history" onClick={() => void clearHistory()}><Trash2 size={14} /> CLEAR CHAT LOGS</button>
          </aside>
        </div>
      )}
    </div>
  );
}

declare global { interface Window { ImageCapture?: new (track: MediaStreamTrack) => { grabFrame(): Promise<ImageBitmap> } } }
