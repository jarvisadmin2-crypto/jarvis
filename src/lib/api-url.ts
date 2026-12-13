const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "");

export function apiUrl(path: string) {
  // Packaged desktop builds run from file:// (origin "null"), so the API
  // origin must come from VITE_API_BASE_URL baked in at build time.
  const fallbackOrigin = window.location.origin === "null" ? "" : window.location.origin;
  return `${configuredApiUrl || fallbackOrigin}${path}`;
}

export function apiFetch(path: string, options?: RequestInit) {
  return fetch(apiUrl(path), { ...options, credentials: "include" });
}
