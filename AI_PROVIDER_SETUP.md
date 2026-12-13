# Live reasoning setup

`/api/ask` checks which Gemini Flash models the configured key can access. It tries the newest standard Flash model first and chooses a fallback from a different version when possible; Flash-Lite is a fallback if the key exposes no alternate version. If the first model is still pending after 2.2 seconds, it starts that alternate in parallel and uses the first successful answer. This can use quota for both requests if the provider does not stop processing the cancelled request. It uses recent messages from the active session. The API key is read only by Nitro on the server; never add it to a `VITE_*` variable or browser code.

Create a Gemini API key in Google AI Studio and set it as `GEMINI_API_KEY` in the server's private environment configuration. Free-tier model availability and request quotas can change. If the quota is unavailable or exhausted, J.A.R.V.I.S. reports that clearly instead of returning canned prototype answers.

The API key must be configured in the environment running Nitro, not merely in the static frontend or GitHub repository. Conversation history is limited to the latest 12 messages in that session and is sent to Gemini to support follow-up questions.
