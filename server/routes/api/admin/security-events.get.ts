import { defineHandler } from "nitro";
import { sql } from "../../../utils/db";
import { requireOwner } from "../../../utils/admin";
import { pruneSecurityData } from "../../../utils/security-events";

export default defineHandler(async (event) => {
  requireOwner(event);
  await pruneSecurityData();
  return sql`
    SELECT e.id, e.event_type, e.severity, e.user_id, e.email, e.ip_address, e.user_agent, e.resource, e.details, e.created_at,
      CASE WHEN e.event_type = 'auth.sign_in.failure' AND e.email IS NOT NULL AND (
        SELECT count(*) FROM jarvis_security_events repeated
        WHERE repeated.event_type = e.event_type AND repeated.email = e.email
          AND repeated.ip_address IS NOT DISTINCT FROM e.ip_address
          AND repeated.created_at > now() - interval '15 minutes'
      ) >= 5 THEN 'high' ELSE e.severity END AS risk_level
    FROM jarvis_security_events e
    WHERE e.created_at >= now() - interval '90 days'
    ORDER BY e.created_at DESC
    LIMIT 250
  `;
});
