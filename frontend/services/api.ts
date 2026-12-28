export const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export function authHeaders(): HeadersInit {
  const token = typeof window === "undefined" ? null : window.sessionStorage.getItem("pickup_access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const auth = authHeaders();
  for (const [key, value] of Object.entries(auth)) headers.set(key, value);
  if (init.body && !headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${apiBase}${path}`, { ...init, headers });
  if (response.status === 401 && typeof window !== "undefined") {
    window.sessionStorage.removeItem("pickup_access_token");
    window.sessionStorage.removeItem("pickup_refresh_token");
  }
  return response;
}

export function saveSession(data: { accessToken: string; refreshToken: string }) {
  window.sessionStorage.setItem("pickup_access_token", data.accessToken);
  window.sessionStorage.setItem("pickup_refresh_token", data.refreshToken);
}
