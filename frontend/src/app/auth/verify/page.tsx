"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import { fetchMe, safeNextPath } from "@/lib/auth";

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const nextPath = safeNextPath(searchParams.get("next"));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      (async () => {
        const me = await fetchMe();
        if (me) {
          router.replace(nextPath);
        } else {
          setError("Missing sign-in token.");
        }
      })();
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(
          `/api/auth/verify?token=${encodeURIComponent(token)}`
        );
        if (!res.ok) {
          const detail = await res.text();
          if (!cancelled) {
            setError(
              res.status === 400
                ? "This link is invalid or has expired. Request a new one from the sign-in page."
                : detail || "This link is invalid or has expired."
            );
          }
          return;
        }
        if (!cancelled) {
          router.replace(nextPath);
          router.refresh();
        }
      } catch {
        if (!cancelled) {
          setError("Could not complete sign-in. Try requesting a new link.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, nextPath, router]);

  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Sign-in failed</h2>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Link
          href="/sign-in"
          className={cn(buttonVariants({ variant: "cta" }))}
        >
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
      Signing you in…
    </div>
  );
}

export default function VerifyPage() {
  return (
    <AppShell
      eyebrow="Account"
      title="Signing in"
      description="Confirming your magic link."
      hideTitle
    >
      <Suspense
        fallback={
          <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            Loading…
          </div>
        }
      >
        <VerifyContent />
      </Suspense>
    </AppShell>
  );
}
