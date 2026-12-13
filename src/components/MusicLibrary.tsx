import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Music2, Pause, Play, Search } from "lucide-react";
import { apiFetch } from "@/lib/api-url";

type Track = { videoId: string; title: string; channel: string; thumbnail: string };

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
  const [selected, setSelected] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const playerRef = useRef<HTMLIFrameElement | null>(null);
  const [videoLink, setVideoLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
      setTracks(data);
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

  function playLink() {
    const videoId = extractVideoId(videoLink);
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      setError("Paste a valid YouTube video, Shorts, or youtu.be link.");
      return;
    }
    setError("");
    setSelected({ videoId, title: "YouTube video", channel: "YouTube", thumbnail: "" });
    setPlaying(true);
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
            <button className={`music-result ${selected?.videoId === track.videoId ? "selected" : ""}`} key={track.videoId} onClick={() => { setSelected(track); setPlaying(true); }}>
              {track.thumbnail ? <img src={track.thumbnail} alt="" loading="lazy" /> : <span className="music-result-art"><Music2 size={20} /></span>}
              <span><b>{track.title}</b><small>{track.channel}</small></span>
              <Play size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="music-player-column">
          <div className="music-player">
            {selected ? <iframe ref={playerRef} key={selected.videoId} src={`https://www.youtube-nocookie.com/embed/${selected.videoId}?autoplay=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}&playsinline=1&rel=0`} title={`YouTube player: ${selected.title}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : <div className="music-player-empty"><Music2 size={34} /><span>SELECT A SONG TO PLAY</span></div>}
          </div>
          <div className="music-now-playing">
            <button className={`arc-play-button ${playing ? "playing" : ""}`} onClick={togglePlayback} disabled={!selected} aria-label={playing ? "Pause current song" : "Play current song"} title={playing ? "Pause playback" : "Play playback"}>
              <span className="arc-play-rings" aria-hidden="true"><i /><i /><i /></span>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
            </button>
            <span className="music-track-label">{selected ? <><b>{selected.title}</b><small>{selected.channel}</small></> : <small>Choose a track to enable playback</small>}</span>
            {selected && <a href={`https://www.youtube.com/watch?v=${selected.videoId}`} target="_blank" rel="noreferrer">OPEN ON YOUTUBE <ExternalLink size={13} /></a>}
          </div>
        </div>
      </div>
      <form className="music-link-form" onSubmit={event => { event.preventDefault(); playLink(); }}>
        <label htmlFor="youtube-link">PLAY A VIDEO LINK</label>
        <div><input id="youtube-link" value={videoLink} onChange={event => setVideoLink(event.target.value)} placeholder="Paste a YouTube video link" /><button type="submit"><Play size={14} /> PLAY HERE</button></div>
      </form>
      <p className="music-disclaimer">Playback uses YouTube’s embedded player and is subject to video availability, creator settings, and YouTube’s terms.</p>
    </section>
  );
}
