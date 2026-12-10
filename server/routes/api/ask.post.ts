import { defineHandler } from "nitro";
import { readBody, createError } from "nitro/h3";
import { sql } from "../../utils/db";

export default defineHandler(async (event) => {
  const body = await readBody<{ sessionId?: string; question?: string }>(event);
  const question = body?.question?.trim();
  const userId = event.context.userId as string;
  if (!question || !body?.sessionId) throw createError({ statusCode: 400, statusMessage: "A question and session are required" });

  const lower = question.toLowerCase();
  let topic = "General";
  let content = "The live reasoning service is not connected in this prototype, so I cannot give you a dependable answer to that particular question. It would be unwise to improvise facts. I can demonstrate the interface with a few prepared examples, or the application can be connected to an AI service.";
  let formula = "PROTOTYPE MODE / LIVE REASONING OFFLINE";
  let title = "New enquiry";

  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(lower)) {
    content = "Good evening. I am online and at your service. What would you like me to examine?";
    formula = "SYSTEM STATUS / ONLINE";
    title = "Opening the command channel";
  } else if (/black hole/.test(lower)) {
    topic = "Astrophysics";
    content = "A black hole forms when enough mass is compressed inside its Schwarzschild radius. In the usual stellar route, a massive star exhausts its nuclear fuel; its core collapses, and if the remnant is too massive for neutron pressure to support, collapse continues. The event horizon is the boundary beyond which light cannot escape.";
    formula = "rₛ = 2GM / c²";
    title = "How a black hole forms";
  } else if (/escape velocity/.test(lower)) {
    topic = "Physics";
    content = "From Earth’s surface, escape velocity is approximately 11.2 kilometres per second, measured relative to the ground and neglecting atmospheric drag and Earth’s rotation. A vehicle need not reach that speed in one burst; a sustained powered trajectory can supply the same total energy.";
    formula = "vₑ = √(2GM / r) ≈ 11.2 km/s";
    title = "Earth escape velocity";
  } else if (/lunar habitat|moon habitat|moon base/.test(lower)) {
    topic = "Engineering";
    content = "A practical first lunar habitat should be a compact, buried module near the lunar south pole. Regolith shielding reduces radiation and micrometeoroid risk; independent life-support loops, replaceable dust seals, and a sheltered power system address the more mundane hazards. The difficult constraint is logistics: every kilogram delivered from Earth is expensive, so local material is best used for shielding, not pressure vessels.";
    formula = "RADIATION SHIELDING / DUST CONTROL / MASS BUDGET";
    title = "Planning a lunar habitat";
  } else if (/roman republic|fall of rome|roman empire/.test(lower)) {
    topic = "History";
    content = "The Roman Republic did not fall in a single event. Inequality, military commands loyal to individual generals, and repeated constitutional violations destabilised it through the first century BCE. Caesar’s dictatorship exposed the crisis; after his assassination in 44 BCE, civil war ended with Octavian’s victory, and in 27 BCE he became Augustus. Republican institutions remained, but real power had shifted to one ruler.";
    formula = "133 BCE: Gracchi · 49 BCE: Caesar crosses the Rubicon · 27 BCE: Augustus";
    title = "The Republic becomes Empire";
  }

  const modelSpec = {
    primitives: Array.from({ length: 16 }, (_, i) => ({
      type: ["torus", "sphere", "box", "cylinder"][i % 4],
      position: [Math.sin(i * 2.4) * .55, (i - 7.5) * .08, Math.cos(i * 2.4) * .55],
      size: [.18 + (i % 3) * .04, .18 + (i % 2) * .04, .18],
      rotation: [i * .13, i * .27, 0],
      color: ["#12d8f2", "#1979bd", "#66ecff", "#274c70"][i % 4],
      glow: i === 0 || i === 8,
      opacity: .92,
    })),
  };

  const prior = await sql`SELECT id FROM jarvis_sessions WHERE id = ${body.sessionId} AND user_id = ${userId}`;
  if (!prior.length) throw createError({ statusCode: 404, statusMessage: "Session not found" });
  await sql`INSERT INTO jarvis_messages(session_id, user_id, role, content, topic) VALUES (${body.sessionId}, ${userId}, 'user', ${question}, ${topic})`;
  await sql`INSERT INTO jarvis_messages(session_id, user_id, role, content, topic, formula, model_spec) VALUES (${body.sessionId}, ${userId}, 'assistant', ${content}, ${topic}, ${formula}, ${JSON.stringify(modelSpec)}::jsonb)`;
  await sql`UPDATE jarvis_sessions SET title = CASE WHEN message_count = 0 THEN ${title} ELSE title END, topic = ${topic}, last_message = ${content.slice(0, 140)}, message_count = message_count + 2, updated_at = now() WHERE id = ${body.sessionId} AND user_id = ${userId}`;
  return { content, topic, formula, modelSpec, title };
});
