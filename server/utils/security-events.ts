import { getRequestHeader, getRequestIP } from "nitro/h3";
import { sql } from "./db";

type RequestEvent = Parameters<typeof getRequestIP>[0];
type EventInput = {
  type: string;
  severity?: "info" | "warning" | "high";
  userId?: string | null;
  email?: string | null;
  resource?: string | null;
  details?: Record<string, string | number | boolean | null>;
};

export async function recordSecurityEvent(event: RequestEvent, input: EventInput) {
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? null;
  const userAgent = getRequestHeader(event, "user-agent")?.slice(0, 240) ?? null;
  try {
    await sql`DELETE FROM jarvis_security_events WHERE created_at < now() - interval '90 days'`;
    await sql`
      INSERT INTO jarvis_security_events (event_type, severity, user_id, email, ip_address, user_agent, resource, details)
      VALUES (${input.type}, ${input.severity ?? "info"}, ${input.userId ?? null}, ${input.email?.slice(0, 254) ?? null}, ${ip}, ${userAgent}, ${input.resource?.slice(0, 180) ?? null}, ${JSON.stringify(input.details ?? {})}::jsonb)
    `;
  } catch {
    return;
  }
}

export async function pruneSecurityData() {
  await sql`DELETE FROM jarvis_security_events WHERE created_at < now() - interval '90 days'`;
  await sql`DELETE FROM jarvis_safety_reports WHERE created_at < now() - interval '90 days'`;
}
