import { apiFetch } from "@/lib/api";

export type AuthUser = {
  id: string;
  email: string;
};

export async function fetchMe(): Promise<AuthUser | null> {
  const res = await apiFetch("/api/auth/me");
  if (!res.ok) {
    return null;
  }
  return (await res.json()) as AuthUser;
}

export async function signOut(): Promise<void> {
  await apiFetch("/api/auth/logout", { method: "POST" });
}

export function safeNextPath(next: string | null, fallback = "/topics"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return fallback;
  }
  return next;
}

export function authRedirectPath(): string {
  if (typeof window === "undefined") {
    return "/sign-in";
  }
  const next = encodeURIComponent(
    window.location.pathname + window.location.search
  );
  return `/sign-in?next=${next}`;
}

export function redirectIfUnauthorized(res: Response): boolean {
  if (res.status === 401) {
    window.location.href = authRedirectPath();
    return true;
  }
  return false;
}
