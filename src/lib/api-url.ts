const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "");

export function apiUrl(path: string) {
  return `${configuredApiUrl || window.location.origin}${path}`;
}

export function apiFetch(path: string, options?: RequestInit) {
  return fetch(apiUrl(path), { ...options, credentials: "include" });
}
