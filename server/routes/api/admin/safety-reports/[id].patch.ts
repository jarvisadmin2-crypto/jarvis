import { defineHandler } from "nitro";
import { readBody, createError, getRouterParam } from "nitro/h3";
import { sql } from "../../../../utils/db";
import { requireOwner } from "../../../../utils/admin";

const STATUSES = ["open", "reviewing", "resolved"] as const;

export default defineHandler(async (event) => {
  requireOwner(event);
  const id = getRouterParam(event, "id");
  const body = await readBody<{ status?: string }>(event);
  if (!id || !body?.status || !(STATUSES as readonly string[]).includes(body.status)) {
    throw createError({ statusCode: 400, statusMessage: "A valid report status is required." });
  }
  const rows = await sql`
    UPDATE jarvis_safety_reports
    SET status = ${body.status}, updated_at = now()
    WHERE id = ${id}
    RETURNING id, reporter_user_id, reporter_email, category, description, status, created_at, updated_at
  `;
  if (!rows[0]) throw createError({ statusCode: 404, statusMessage: "Safety report not found." });
  return rows[0];
});
