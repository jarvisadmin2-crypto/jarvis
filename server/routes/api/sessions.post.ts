import { defineHandler } from "nitro";
import { readBody, createError } from "nitro/h3";
import { sql } from "../../utils/db";
export default defineHandler(async (event) => {
 const body = await readBody<{title?:string}>(event); const title = (body?.title || "New session").slice(0,80);
 const rows = await sql`INSERT INTO jarvis_sessions (user_id,title,topic) VALUES (${event.context.userId as string},${title},'General') RETURNING id,title,topic,last_message,message_count,created_at`;
 if (!rows[0]) throw createError({statusCode:500,statusMessage:"Unable to create session"}); return rows[0];
});
