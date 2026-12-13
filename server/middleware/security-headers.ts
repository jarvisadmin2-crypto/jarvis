import { defineHandler } from "nitro";
import { setResponseHeader } from "nitro/h3";

export default defineHandler((event) => {
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  setResponseHeader(event, "X-Frame-Options", "SAMEORIGIN");
  setResponseHeader(event, "Referrer-Policy", "strict-origin-when-cross-origin");
  setResponseHeader(event, "Permissions-Policy", "camera=(), payment=(), usb=()");
});
