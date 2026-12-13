import { defineHandler } from "nitro";
import { createError, getRequestHeader, getRequestURL } from "nitro/h3";
import { getSessionFromCookie } from "../utils/session";
import { recordSecurityEvent } from "../utils/security-events";

const PUBLIC_PREFIXES = ["/api/auth/", "/auth/"];

export default defineHandler(async (event) => {
  const url = getRequestURL(event);
  if (event.method === "OPTIONS" || PUBLIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;
  if (!url.pathname.startsWith("/api/")) return;
  const session = await getSessionFromCookie(getRequestHeader(event, "cookie") ?? null, url.protocol === "http:");
  if (!session?.user) {
    await recordSecurityEvent(event, { type: "api.unauthorized", severity: "warning", resource: `${event.method} ${url.pathname}` });
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  }
  event.context.userId = session.user.id;
  event.context.userEmail = session.user.email;
  event.context.emailVerified = session.user.emailVerified;
});
