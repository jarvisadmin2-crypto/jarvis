import { defineHandler } from "nitro";
import { getRequestHeaders, getRequestURL, readRawBody } from "nitro/h3";
import { normalizeAuthCookieHeader } from "../../../utils/session";
import { recordSecurityEvent } from "../../../utils/security-events";

const NEON_AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL!;
const FORWARDED_REQUEST_HEADERS = new Set(["accept", "accept-language", "authorization", "content-type", "cookie", "origin", "referer", "user-agent", "x-forwarded-for"]);

function getAccountEmail(body: unknown) {
  if (typeof body !== "string" && !(body instanceof Uint8Array)) return null;
  try {
    const data = JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body)) as { email?: unknown };
    return typeof data.email === "string" ? data.email.trim().toLowerCase().slice(0, 254) : null;
  } catch {
    return null;
  }
}

export default defineHandler(async (event) => {
  const url = getRequestURL(event);
  const upstreamPath = url.pathname.startsWith("/api/auth") ? url.pathname.slice("/api/auth".length) || "/" : url.pathname;
  const forwardedHeaders = new Headers();
  const incomingHeaders = getRequestHeaders(event);
  for (const [key, value] of Object.entries(incomingHeaders)) {
    const headerName = key.toLowerCase();
    if (!value || !FORWARDED_REQUEST_HEADERS.has(headerName)) continue;
    forwardedHeaders.set(headerName, value);
  }
  const cookieHeader = forwardedHeaders.get("cookie");
  if (cookieHeader) {
    const normalizedCookie = normalizeAuthCookieHeader(cookieHeader, url.protocol === "http:");
    if (normalizedCookie) forwardedHeaders.set("cookie", normalizedCookie);
    else forwardedHeaders.delete("cookie");
  }
  const body = event.method === "GET" || event.method === "HEAD" ? undefined : await readRawBody(event, false);
  const accountEmail = getAccountEmail(body);
  const upstream = await fetch(`${NEON_AUTH_BASE_URL}${upstreamPath}${url.search}`, { method: event.method, headers: forwardedHeaders, body: body as BodyInit | undefined, redirect: "manual" });

  const authAction = upstreamPath === "/sign-in/email" ? "auth.sign_in"
    : upstreamPath === "/sign-up/email" ? "auth.sign_up"
    : null;
  if (authAction) {
    await recordSecurityEvent(event, {
      type: `${authAction}.${upstream.ok ? "success" : "failure"}`,
      severity: upstream.ok ? "info" : "warning",
      email: accountEmail,
      resource: upstreamPath,
      details: { httpStatus: upstream.status },
    });
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => { if (key.toLowerCase() !== "set-cookie") responseHeaders.set(key, value); });
  for (let cookie of upstream.headers.getSetCookie?.() ?? []) {
    if (url.protocol === "http:") {
      cookie = cookie.replaceAll("__Secure-", "__Secure_").replaceAll("__Host-", "__Host_");
      cookie = cookie.replaceAll("; Secure", "").replaceAll(";Secure", "").replaceAll("; Partitioned", "").replaceAll(";Partitioned", "");
      cookie = cookie.replace(/;[ ]*Domain=[^;]*/gi, "");
      cookie = cookie.replaceAll("; SameSite=None", "; SameSite=Lax").replaceAll(";SameSite=None", ";SameSite=Lax");
    }
    responseHeaders.append("set-cookie", cookie);
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
});
