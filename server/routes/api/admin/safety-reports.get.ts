import { defineHandler } from "nitro";
import { sql } from "../../../utils/db";
import { requireOwner } from "../../../utils/admin";
import { pruneSecurityData } from "../../../utils/security-events";

export default defineHandler(async (event) => {
  requireOwner(event);
  await pruneSecurityData();
  return sql`
    SELECT id, reporter_user_id, reporter_email, category, description, status, created_at, updated_at
    FROM jarvis_safety_reports
    WHERE created_at >= now() - interval '90 days'
    ORDER BY created_at DESC
    LIMIT 250
  `;
});
