/** Browser-visible API base. Empty = same origin (use with host Nginx /api → backend). */
export function apiUrl(path: string): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE ?? "";
  const base = raw.replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  if (!base) {
    return p;
  }
  return `${base}${p}`;
}

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), { ...init, credentials: "include" });
}
