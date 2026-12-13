import { defineHandler } from "nitro";
import { readBody, createError } from "nitro/h3";
import { sql } from "../../utils/db";
import { recordSecurityEvent } from "../../utils/security-events";

const CATEGORIES = ["account", "conversation", "other"] as const;

export default defineHandler(async (event) => {
  const body = await readBody<{ category?: string; description?: string }>(event);
  const category = body?.category;
  const description = body?.description?.trim();
  if (!category || !(CATEGORIES as readonly string[]).includes(category)) {
    throw createError({ statusCode: 400, statusMessage: "Choose a report category." });
  }
  if (!description || description.length < 10 || description.length > 2000) {
    throw createError({ statusCode: 400, statusMessage: "Describe the issue in 10–2,000 characters. Do not include passwords or tokens." });
  }
  const userId = event.context.userId as string;
  const email = event.context.userEmail as string;
  const rows = await sql`
    INSERT INTO jarvis_safety_reports (reporter_user_id, reporter_email, category, description)
    VALUES (${userId}, ${email}, ${category}, ${description})
    RETURNING id, category, status, created_at
  `;
  await recordSecurityEvent(event, {
    type: "safety_report.submitted",
    severity: "info",
    userId,
    email,
    resource: "POST /api/safety-reports",
    details: { category },
  });
  return rows[0];
});
