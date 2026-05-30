"use client";

import { useEffect, useState } from "react";

import { type AuthUser, authRedirectPath, fetchMe } from "@/lib/auth";

export function useRequireAuth(): { user: AuthUser | null; ready: boolean } {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetchMe();
      if (cancelled) {
        return;
      }
      if (!me) {
        window.location.href = authRedirectPath();
        return;
      }
      setUser(me);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { user, ready };
}
