import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Music2, Pause, Play, Search, X } from "lucide-react";
import { apiFetch } from "@/lib/api-url";

type Track = { videoId: string; title: string; channel: string; thumbnail: string };
type PictureWindowApi = { requestWindow(options: { width: number; height: number }): Promise<Window> };
type WindowWithPictureInPicture = Window & { documentPictureInPicture?: PictureWindowApi };

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&quot;/gi, String.fromCharCode(34))
    .replace(/&apos;|&#0*39;/gi, "'")
    .replace(/&amp;/gi, "&");
}

function extractVideoId(value: string) {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
    if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
      return url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/)?.[1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export default function MusicLibrary({ requestQuery, compact }: { requestQuery: { query: string; key: number }; compact: boolean }) {
  const [query, setQuery] = useState("");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selected, setSelected] = useState<Track | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const videoId = params.get("musicVideo");
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return {
      videoId,
      title: params.get("musicTitle") || "YouTube video",
      channel: params.get("musicChannel") || "YouTube",
      thumbnail: params.get("musicThumbnail") || "",
    };
  });
  const [playing, setPlaying] = useState(false);
  const [videoLink, setVideoLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [overlayMessage, setOverlayMessage] = useState("");
  const [pictureWindow, setPictureWindow] = useState<Window | null>(null);
  const playerRef = useRef<HTMLIFrameElement | null>(null);

  const search = useCallback(async (term: string) => {
    const value = term.trim();
    if (!value) return;
    setQuery(value);
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch(`/api/youtube-search?q=${encodeURIComponent(value)}`);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.statusMessage || data?.message || `YouTube search endpoint returned HTTP ${response.status}.`);
      if (!Array.isArray(data)) throw new Error("YouTube search returned an unexpected response.");
      setTracks(data.map((track: Track) => ({ ...track, title: decodeHtmlEntities(track.title), channel: decodeHtmlEntities(track.channel) })));
      if (!data.length) setError("No playable results found. Try a different search.");
    } catch (cause) {
      setTracks([]);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!requestQuery.query) return;
    setQuery(requestQuery.query);
    void search(requestQuery.query);
  }, [requestQuery.key, requestQuery.query, search]);

  useEffect(() => {
    if (!pictureWindow) return;
    const closeOverlay = () => setPictureWindow(null);
    pictureWindow.addEventListener("pagehide", closeOverlay, { once: true });
    pictureWindow.document.title = "J.A.R.V.I.S. Music Player";
    return () => {
      pictureWindow.removeEventListener("pagehide", closeOverlay);
      if (!pictureWindow.closed) pictureWindow.close();
    };
  }, [pictureWindow]);

  function selectTrack(track: Track) {
    setSelected(track);
    setPlaying(true);
    void openFloatingOverlay();
  }

  function playLink() {
    const videoId = extractVideoId(videoLink);
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      setError("Paste a valid YouTube video, Shorts, or youtu.be link.");
      return;
    }
    setError("");
    selectTrack({ videoId, title: "YouTube video", channel: "YouTube", thumbnail: "" });
  }

  function togglePlayback() {
    if (!selected) return;
    const nextPlaying = !playing;
    playerRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func: nextPlaying ? "playVideo" : "pauseVideo", args: [] }),
      "https://www.youtube-nocookie.com",
    );
    setPlaying(nextPlaying);
  }

  async function openFloatingOverlay() {
    if (pictureWindow && !pictureWindow.closed) {
      pictureWindow.focus();
      return;
    }
    if (window.self !== window.top) {
      setOverlayMessage("Dyad embeds the preview in a frame, which blocks browser-level floating windows. Open this song in a standalone tab, then choose Pop Out Player.");
      return;
    }
    const pip = (window as WindowWithPictureInPicture).documentPictureInPicture;
    if (!pip) {
      setOverlayMessage("Floating overlays need a browser with Picture-in-Picture window support.");
      return;
    }
    try {
      const popup = await pip.requestWindow({ width: 420, height: 170 });
      setPictureWindow(popup);
      setOverlayMessage("");
    } catch {
      setOverlayMessage("The floating player could not open. Try again from the pop-out button.");
    }
  }

  function standalonePlayerUrl() {
    if (!selected) return window.location.href;
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({
      musicVideo: selected.videoId,
      musicTitle: selected.title,
      musicChannel: selected.channel,
      musicThumbnail: selected.thumbnail,
    }).toString();
    url.hash = "";
    return url.toString();
  }

  return (
    <section className={`music-library ${compact ? "is-compact" : ""} ${compact && !selected ? "is-empty" : ""}`} aria-label="YouTube music library">
      <header className="music-heading">
        <div><span>YOUTUBE / IN-APP PLAYER</span><h2>Song library</h2><p>Search YouTube videos and play an embeddable result here.</p></div>
        <Music2 size={25} aria-hidden="true" />
      </header>
      <form className="music-search" onSubmit={event => { event.preventDefault(); void search(query); }}>
        <Search size={18} aria-hidden="true" />
        <input aria-label="Search YouTube songs" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search for a song, artist, or album…" />
        <button type="submit" disabled={loading || !query.trim()}>{loading ? "SEARCHING" : "SEARCH"}</button>
      </form>
      <div className="music-grid">
        <div className="music-results" aria-live="polite">
          {loading && <p className="music-feedback" role="status">Searching YouTube…</p>}
          {!loading && error && <div className="music-feedback music-error" role="status"><p>{error}</p><a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`} target="_blank" rel="noreferrer">SEARCH THIS ON YOUTUBE <ExternalLink size={13} /></a><small>Copy a video link from YouTube and paste it below to play it here.</small></div>}
          {!loading && !error && tracks.length === 0 && <p className="music-feedback">Search for a song, or paste a YouTube link below.</p>}
          {tracks.map(track => (
            <button className={`music-result ${selected?.videoId === track.videoId ? "selected" : ""}`} key={track.videoId} onClick={() => selectTrack(track)}>
              {track.thumbnail ? <img src={track.thumbnail} alt="" loading="lazy" /> : <span className="music-result-art"><Music2 size={20} /></span>}
              <span><b>{track.title}</b><small>{track.channel}</small></span>
              <Play size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="music-player-column">
          <div className="music-player">
            {selected ? <iframe ref={playerRef} key={selected.videoId} src={`https://www.youtube-nocookie.com/embed/${selected.videoId}?autoplay=${playing ? 1 : 0}&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}&playsinline=1&rel=0`} title={`YouTube player: ${selected.title}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : <div className="music-player-empty"><Music2 size={34} /><span>SELECT A SONG TO PLAY</span></div>}
          </div>
          <div className="music-now-playing">
            <button className={`arc-play-button ${playing ? "playing" : ""}`} onClick={togglePlayback} disabled={!selected} aria-label={playing ? "Pause current song" : "Play current song"} title={playing ? "Pause playback" : "Play playback"}>
              <span className="arc-play-rings" aria-hidden="true"><i /><i /><i /></span>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
            </button>
            <span className="music-track-label">{selected ? <><b>{selected.title}</b><small>{selected.channel}</small></> : <small>Choose a track to enable playback</small>}</span>
            <div className="music-actions">
              {selected && <button className="music-overlay-button" onClick={() => void openFloatingOverlay()}><ExternalLink size={13} /> {pictureWindow ? "OVERLAY OPEN" : "POP OUT PLAYER"}</button>}
              {selected && <a href={`https://www.youtube.com/watch?v=${selected.videoId}`} target="_blank" rel="noreferrer">OPEN ON YOUTUBE <ExternalLink size={13} /></a>}
            </div>
          </div>
          {overlayMessage && <p className="music-overlay-message" role="status">{overlayMessage}</p>}
          {selected && window.self !== window.top && <a className="music-standalone-link" href={standalonePlayerUrl()} target="_blank" rel="noreferrer">OPEN THIS PLAYER IN A STANDALONE TAB <ExternalLink size={13} /></a>}
        </div>
      </div>
      <form className="music-link-form" onSubmit={event => { event.preventDefault(); playLink(); }}>
        <label htmlFor="youtube-link">PLAY A VIDEO LINK</label>
        <div><input id="youtube-link" value={videoLink} onChange={event => setVideoLink(event.target.value)} placeholder="Paste a YouTube video link" /><button type="submit"><Play size={14} /> PLAY HERE</button></div>
      </form>
      <p className="music-disclaimer">Playback uses YouTube’s embedded player and is subject to video availability, creator settings, and YouTube’s terms.</p>
      {pictureWindow && selected && createPortal(
        <>
          <style>{`html,body{width:100%;height:100%;margin:0;background:#07141f;color:#dff7fb;font-family:Arial,sans-serif}body{overflow:hidden}.pip-shell{height:100%;box-sizing:border-box;display:grid;grid-template-columns:148px 58px minmax(0,1fr) 26px;align-items:center;gap:12px;padding:10px 13px;background:radial-gradient(ellipse at 50% 0%,#102b3b,#07141f 75%);border:1px solid #28728a;border-radius:13px}.pip-art{width:148px;height:84px;display:grid;place-items:center;overflow:hidden;border:1px solid #2c6579;border-radius:9px;background:#0b2634;color:#57dff0}.pip-art img{width:100%;height:100%;object-fit:cover}.pip-controls{position:relative;display:grid;place-items:center;width:52px;height:52px;border:1px solid #8df5ff;border-radius:50%;background:radial-gradient(circle,#bbffff,#25c9ea 24%,#07516c 61%,#07141f);color:#e8ffff;box-shadow:0 0 12px #38dbf4,0 0 30px #12a9d477;cursor:pointer}.pip-controls.pip-playing{animation:reactor-pulse 1.2s ease-in-out infinite}.pip-info{min-width:0}.pip-kicker{color:#55dff0;font:9px monospace;letter-spacing:1.2px}.pip-title{overflow:hidden;margin-top:6px;font-size:12px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}.pip-channel{overflow:hidden;margin-top:5px;color:#89a7b5;font-size:10px;text-overflow:ellipsis;white-space:nowrap}.pip-close{display:grid;place-items:center;width:25px;height:25px;border:1px solid #31596a;border-radius:50%;background:#0b1c29;color:#adcbd5;cursor:pointer}@keyframes reactor-pulse{50%{transform:scale(1.06);box-shadow:0 0 18px #65f3ff,0 0 39px #12a9d4aa}}`}</style>
          <div className="pip-shell">
            <div className="pip-art">{selected.thumbnail ? <img src={selected.thumbnail} alt="" /> : <Music2 size={30} />}</div>
            <button className={`pip-controls ${playing ? "pip-playing" : ""}`} onClick={togglePlayback} aria-label={playing ? "Pause song" : "Play song"}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
            <div className="pip-info"><div className="pip-kicker">NOW PLAYING · J.A.R.V.I.S.</div><div className="pip-title">{selected.title}</div><div className="pip-channel">{selected.channel}</div></div>
            <button className="pip-close" onClick={() => pictureWindow.close()} aria-label="Close floating player"><X size={15} /></button>
          </div>
        </>,
        pictureWindow.document.body,
      )}
    </section>
  );
}
