import { defineHandler } from "nitro";
import { createError, getQuery } from "nitro/h3";

const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

type YouTubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string }; default?: { url?: string } } };
  }>;
};

export default defineHandler(async (event) => {
  const query = getQuery(event).q;
  const searchTerm = typeof query === "string" ? query.trim() : "";
  if (searchTerm.length < 2 || searchTerm.length > 160) {
    throw createError({ statusCode: 400, statusMessage: "Enter a search between 2 and 160 characters." });
  }
  if (!YOUTUBE_API_KEY) {
    throw createError({ statusCode: 503, statusMessage: "YouTube search needs a server-side YOUTUBE_API_KEY. You can still paste a YouTube video link below to play it here." });
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.search = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    maxResults: "8",
    safeSearch: "moderate",
    q: searchTerm,
    key: YOUTUBE_API_KEY,
  }).toString();

  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  } catch {
    throw createError({ statusCode: 502, statusMessage: "YouTube search is temporarily unavailable. Try again shortly." });
  }
  if (!response.ok) {
    throw createError({ statusCode: 502, statusMessage: response.status === 403
      ? "YouTube search access was denied. Check the server API key and YouTube Data API quota."
      : `YouTube search failed (HTTP ${response.status}).` });
  }
  const data = await response.json() as YouTubeSearchResponse;
  return (data.items ?? []).flatMap((item) => {
    const videoId = item.id?.videoId;
    const title = item.snippet?.title;
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !title) return [];
    return [{
      videoId,
      title,
      channel: item.snippet?.channelTitle ?? "YouTube",
      thumbnail: item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.default?.url ?? "",
    }];
  });
});
