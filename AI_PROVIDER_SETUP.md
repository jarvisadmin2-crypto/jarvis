# Live reasoning setup

`/api/ask` now uses Google Gemini 2.5 Pro and recent messages from the active session. The API key is read only by Nitro on the server; never add it to a `VITE_*` variable or browser code.

Create a Gemini API key in Google AI Studio and set it as `GEMINI_API_KEY` in the server's private environment configuration. The current Gemini free tier is subject to model availability, request quotas, and Google policy changes. If the free quota is unavailable or exhausted, J.A.R.V.I.S. reports that clearly instead of returning canned prototype answers.

The API key must be configured in the environment running Nitro, not merely in the static frontend or GitHub repository. Conversation history is limited to the latest 20 messages in that session and is sent to Gemini to support follow-up questions.
