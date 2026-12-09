import { defineHandler } from "nitro";
import { sql } from "../../utils/db";
export default defineHandler(async (event) => sql`SELECT id, title, topic, last_message, message_count, created_at FROM jarvis_sessions WHERE user_id = ${event.context.userId as string} ORDER BY updated_at DESC`);
