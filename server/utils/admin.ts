import { createError } from "nitro/h3";

export function isOwner(event: { context: { userEmail?: string; emailVerified?: boolean } }) {
  const configuredOwner = process.env.JARVIS_OWNER_EMAIL?.trim().toLowerCase();
  const signedInEmail = event.context.userEmail?.trim().toLowerCase();
  return Boolean(configuredOwner && signedInEmail && event.context.emailVerified === true && configuredOwner === signedInEmail);
}

export function requireOwner(event: { context: { userEmail?: string; emailVerified?: boolean } }) {
  if (!isOwner(event)) throw createError({ statusCode: 403, statusMessage: "Owner access required." });
}
