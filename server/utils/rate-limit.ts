import { getRequestIP } from "nitro/h3";
import { sql } from "./db";

type RequestEvent = Parameters<typeof getRequestIP>[0];

export type RateLimitRule = {
  /** Bucket name, e.g. "ask" or "api". */
  name: string;
  /** Maximum requests allowed inside the window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
};

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

/**
 * Fixed-window rate limiting backed by the security-events table.
 *
 * Every counted request is recorded as a `rate_limit.hit` event with the
 * bucket name in `details`, so the owner console shows both the limit
 * breaches (`rate_limit.exceeded`) and the underlying traffic. Rows are
 * pruned with the rest of the security data after 90 days; the counting
 * query only looks at the current window, so old rows cost nothing.
 *
 * Note: this is per-process accurate only to the extent the database is the
 * shared source of truth — because counting happens in SQL, it works across
 * server instances sharing the same Neon database.
 */
export async function checkRateLimit(
  event: RequestEvent,
  rule: RateLimitRule,
  identity: { userId?: string | null; email?: string | null },
): Promise<RateLimitResult> {
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? "unknown";
  const subject = identity.userId ?? identity.email ?? ip;
  const windowStart = new Date(Date.now() - rule.windowSeconds * 1000).toISOString();

  const rows = await sql`
    SELECT count(*)::int AS hits,
           min(created_at) AS oldest
    FROM jarvis_security_events
    WHERE event_type = 'rate_limit.hit'
      AND details->>'bucket' = ${rule.name}
      AND details->>'subject' = ${subject}
      AND created_at >= ${windowStart}
  `;
  const hits = Number(rows[0]?.hits ?? 0);

  if (hits >= rule.limit) {
    const oldest = rows[0]?.oldest ? new Date(rows[0].oldest as string).getTime() : Date.now();
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + rule.windowSeconds * 1000 - Date.now()) / 1000),
    );
    return { allowed: false, retryAfterSeconds };
  }

  await sql`
    INSERT INTO jarvis_security_events (event_type, severity, user_id, email, ip_address, user_agent, resource, details)
    VALUES (
      'rate_limit.hit', 'info', ${identity.userId ?? null}, ${identity.email ?? null}, ${ip},
      ${null}, ${null},
      ${JSON.stringify({ bucket: rule.name, subject, windowSeconds: rule.windowSeconds })}::jsonb
    )
  `;
  return { allowed: true };
}
