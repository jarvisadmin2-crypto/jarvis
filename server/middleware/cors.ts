import { defineHandler } from "nitro";
import { getRequestHeader, setResponseHeader, setResponseStatus } from "nitro/h3";

const allowedOrigins = (process.env.NITRO_CORS_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export default defineHandler((event) => {
  const origin = getRequestHeader(event, "origin");
  if (!origin || !allowedOrigins.includes(origin)) return;

  setResponseHeader(event, "Access-Control-Allow-Origin", origin);
  setResponseHeader(event, "Access-Control-Allow-Credentials", "true");
  setResponseHeader(event, "Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  setResponseHeader(event, "Access-Control-Allow-Headers", "Content-Type, Authorization");
  setResponseHeader(event, "Vary", "Origin");

  if (event.method === "OPTIONS") {
    setResponseStatus(event, 204);
    return "";
  }
});
