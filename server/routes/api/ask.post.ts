import { defineHandler } from "nitro";
import { readBody, createError } from "nitro/h3";
import { sql } from "../../utils/db";
export default defineHandler(async (event) => {
 const body=await readBody<{sessionId?:string;question?:string}>(event); const question=body?.question?.trim(); const userId=event.context.userId as string;
 if(!question||!body?.sessionId) throw createError({statusCode:400,statusMessage:"A question and session are required"});
 const topic=/orbit|space|star|planet|black hole/i.test(question)?"Astrophysics":/math|equation|calculate|integral|derivative/i.test(question)?"Mathematics":/history|historical|century/i.test(question)?"History":/engineer|bridge|engine|material/i.test(question)?"Engineering":"General";
 const clean=question.replace(/[?!.]+$/g,"");
 const content=`${clean} is best understood by separating the governing principles from the practical constraints. The key result follows from the available evidence and the assumptions stated; where a value depends on conditions, I have made those conditions explicit. A precise answer is preferable to a confident fiction.`;
 const formula=topic==="Mathematics"?"State the knowns → select the relation → evaluate → verify units":"OBSERVATION  /  PRINCIPLE  /  CONSEQUENCE";
 const modelSpec={primitives:Array.from({length:16},(_,i)=>({type:i%4===0?"torus":i%4===1?"sphere":i%4===2?"box":"cylinder",position:[Math.sin(i*2.4)*.55,(i-7.5)*.08,Math.cos(i*2.4)*.55],size:[.18+(i%3)*.04,.18+(i%2)*.04,.18],rotation:[i*.13,i*.27,0],color:["#12d8f2","#1979bd","#66ecff","#274c70"][i%4],glow:i===0||i===8,opacity:.92}))};
 const prior=await sql`SELECT id FROM jarvis_sessions WHERE id=${body.sessionId} AND user_id=${userId}`; if(!prior.length) throw createError({statusCode:404,statusMessage:"Session not found"});
 await sql`INSERT INTO jarvis_messages(session_id,user_id,role,content,topic) VALUES (${body.sessionId},${userId},'user',${question},${topic})`;
 await sql`INSERT INTO jarvis_messages(session_id,user_id,role,content,topic,formula,model_spec) VALUES (${body.sessionId},${userId},'assistant',${content},${topic},${formula},${JSON.stringify(modelSpec)}::jsonb)`;
 const title=question.split(/\s+/).slice(0,5).join(" ").replace(/[^\w -]/g,"")||"New enquiry";
 await sql`UPDATE jarvis_sessions SET title=CASE WHEN message_count=0 THEN ${title} ELSE title END,topic=${topic},last_message=${content.slice(0,140)},message_count=message_count+2,updated_at=now() WHERE id=${body.sessionId} AND user_id=${userId}`;
 return {content,topic,formula,modelSpec,title};
});
