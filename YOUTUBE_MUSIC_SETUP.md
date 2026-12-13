# YouTube song search and playback

J.A.R.V.I.S. uses YouTube Data API v3 to search for embeddable videos and the official YouTube privacy-enhanced embed player for playback. Search results are limited by the Google Cloud project's YouTube API quota and video owner playback/embed settings. The app does not download or proxy audio.

To enable title-based song search, enable **YouTube Data API v3** in a Google Cloud project, create an API key, restrict it to that API, and configure it as the server-only `YOUTUBE_API_KEY` environment variable for Nitro. Never put it in `VITE_*`, React code, or source control. The key is sent only from the server to Google for searches. Restart/redeploy the server after changing environment variables.

Without the key, search-by-title is unavailable, but the Music page still supports pasting a YouTube video URL or video ID to play an embeddable result in the app.

Ask J.A.R.V.I.S. to “play [song or artist]” to open the Music page and search for it. Playback begins when a result is selected, since browsers generally block autoplay before an explicit play action.
