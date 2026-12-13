# Security model

## Authentication & authorization

- All accounts use **Neon Auth** (email + password with email verification).
  There is no custom password handling anywhere in this codebase.
- Every `/api/*` route except the auth proxy requires a valid session cookie;
  the auth middleware resolves the session server-side and rejects
  unauthenticated calls with `401`.
- Chat sessions and messages are always filtered by the signed-in user's ID in
  SQL, so one operator cannot read another's history.

## Owner-only security console

- The owner is determined **server-side** by matching the signed-in,
  email-verified address against the `JARVIS_OWNER_EMAIL` environment variable.
  The address is never hardcoded in client code.
- `/api/admin/*` endpoints re-check ownership on every request and return
  `403` for everyone else. The dashboard at `/admin/security` only renders data
  after the server confirms owner status.
- Anyone may create a normal account; only the verified owner email unlocks
  the console.

## What is logged (90-day retention)

`jarvis_security_events` records, at most:

- sign-in / sign-up success and failure (with HTTP status only)
- unauthorized API attempts
- safety-report submissions
- event type, severity, account email/user ID, IP address, truncated
  user-agent, resource path, and timestamp

Passwords, auth tokens, cookies, and chat message contents are **never**
written to the security log. Rows older than 90 days are pruned automatically.

Repeated sign-in failures (5+ for the same email + IP within 15 minutes) are
flagged as **high risk** in the console.

## Safety reports

Signed-in users can file a report from Settings (`POST /api/safety-reports`,
category + 10–2,000 character description). Reports are visible only in the
owner console, where the owner can move them between `open`, `reviewing`, and
`resolved`. Reports are also pruned after 90 days.

## Secrets

Server-only environment variables (never prefixed with `VITE_`, never imported
from `src/`):

- `DATABASE_URL` — Neon Postgres connection
- `NEON_AUTH_BASE_URL` — Neon Auth endpoint
- `GEMINI_API_KEY` — AI provider key
- `YOUTUBE_API_KEY` — YouTube Data API key
- `JARVIS_OWNER_EMAIL` — verified owner email for the security console
- `NITRO_CORS_ORIGINS` — comma-separated allowed browser/native origins

The only client-visible variable is `VITE_API_BASE_URL` (the public API
origin), which contains no secret.

## Transport & headers

- Session cookies are `Secure` + `SameSite` on HTTPS deployments; the auth
  proxy normalizes cookie attributes for local HTTP development only.
- Responses carry `X-Content-Type-Options: nosniff`, `X-Frame-Options:
  SAMEORIGIN`, a restrictive `Referrer-Policy`, and a `Permissions-Policy`
  disabling camera/payment/USB.
- CORS is allow-list based (`NITRO_CORS_ORIGINS`) with credentials; unknown
  origins receive no CORS headers.

## Rate limiting

Authenticated API traffic is rate-limited server-side with fixed windows
counted in the database (so limits hold across server instances):

- `POST /api/ask` — 20 requests per user per minute (protects the AI quota)
- All other `/api/*` routes — 300 requests per user per minute

Breaches return `429` with a `Retry-After` header and are recorded as
`rate_limit.exceeded` events in the owner console. Auth proxy routes are
exempt (Neon Auth applies its own protections there).

## Known limitations

- Rate-limit buckets are keyed by user ID when signed in, falling back to IP
  address; a determined attacker rotating accounts can still consume provider
  quota, which is why the owner console surfaces the traffic.
- IP addresses are taken from `X-Forwarded-For` when present, which is correct
  behind the hosting proxy but should be re-validated if the deployment topology
  changes.
- The Windows desktop build is unsigned by default; see `WINDOWS_BUILD.md`.
