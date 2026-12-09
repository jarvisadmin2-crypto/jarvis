import { defineHandler } from "nitro";
import { getRouterParam } from "nitro/h3";
import { sql } from "../../../utils/db";
export default defineHandler(async (event) => sql`SELECT id,role,content,topic,formula,model_spec,created_at FROM jarvis_messages WHERE session_id=${getRouterParam(event,"id")} AND user_id=${event.context.userId as string} ORDER BY created_at ASC`);
