import { defineHandler } from "nitro";
import { createError, getRequestURL, setResponseHeader } from "nitro/h3";
import { checkRateLimit } from "../utils/rate-limit";
import { recordSecurityEvent } from "../utils/security-events";

const PUBLIC_PREFIXES = ["/api/auth/", "/auth/"];

/** Expensive AI endpoint: 20 requests per user per minute. */
const ASK_RULE = { name: "ask", limit: 20, windowSeconds: 60 };
/** General authenticated API traffic: 300 requests per user per minute. */
const API_RULE = { name: "api", limit: 300, windowSeconds: 60 };

export default defineHandler(async (event) => {
  const url = getRequestURL(event);
  if (event.method === "OPTIONS" || PUBLIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;
  if (!url.pathname.startsWith("/api/")) return;

  // Auth middleware runs before this one and populates the identity; if it
  // has not (e.g. middleware ordering changes), fall back to IP-only buckets
  // via an empty identity — checkRateLimit handles nulls.
  const userId = (event.context.userId as string | undefined) ?? null;
  const email = (event.context.userEmail as string | undefined) ?? null;

  const rules = url.pathname === "/api/ask" && event.method === "POST"
    ? [ASK_RULE, API_RULE]
    : [API_RULE];

  for (const rule of rules) {
    const result = await checkRateLimit(event, rule, { userId, email });
    if (!result.allowed) {
      setResponseHeader(event, "Retry-After", String(result.retryAfterSeconds));
      await recordSecurityEvent(event, {
        type: "rate_limit.exceeded",
        severity: "warning",
        userId,
        email,
        resource: `${event.method} ${url.pathname}`,
        details: { bucket: rule.name, retryAfterSeconds: result.retryAfterSeconds },
      });
      throw createError({
        statusCode: 429,
        statusMessage: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
      });
    }
  }
});
