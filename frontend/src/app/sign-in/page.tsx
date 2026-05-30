"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { WelcomeLayout } from "@/components/welcome-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api";
import { fetchMe, safeNextPath } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/http-error";
function SignInHero() {
  return (
    <div className="flex flex-col gap-5 text-center lg:text-left">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground/70">
        Learn by explaining
      </p>
      <h1 className="font-heading text-[2rem] font-medium leading-[1.15] tracking-tight text-foreground sm:text-[2.35rem]">
        A calm place to think and truly understand.
      </h1>
      <p className="text-pretty text-base leading-relaxed text-muted-foreground/90">
        Your explanations and practice sessions stay with you — synced quietly
        across devices as your understanding grows.
      </p>
    </div>
  );
}

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetchMe();
      if (cancelled) return;
      if (me) {
        router.replace(nextPath);
        return;
      }
      setCheckingSession(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        throw new Error(
          await apiErrorMessage(res, "Could not send sign-in link. Try again.")
        );
      }
      setSent(true);
      toast.success("Check your email for a sign-in link.");
    } catch (err) {
      toast.error("Could not send link", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <div className="auth-surface flex items-center justify-center p-8 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Loading…
      </div>
    );
  }

  if (sent) {
    return (
      <div className="auth-surface flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <h2 className="font-heading text-xl font-medium tracking-tight">
            Check your email
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            We sent a link to <span className="text-foreground">{email}</span>.
            It expires in a few minutes.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="transition-transform active:scale-[0.98]"
          onClick={() => setSent(false)}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="auth-surface flex flex-col gap-5 p-6 sm:p-8"
    >
      <div className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-medium tracking-tight">
          Continue to Learner
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Email me a sign-in link — no password needed.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email" className="text-muted-foreground">
          Email
        </Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="h-11 border-border/60 bg-background/50 transition-[border-color,box-shadow] duration-200 focus-visible:border-primary/40 focus-visible:ring-primary/20"
        />
      </div>
      <Button
        type="submit"
        variant="cta"
        disabled={loading}
        className="h-11 transition-transform active:scale-[0.98]"
      >
        {loading ? (
          <>
            <Loader2 data-icon="inline-start" className="animate-spin" />
            Sending link…
          </>
        ) : (
          "Continue with email"
        )}
      </Button>
      <p className="text-center text-xs text-muted-foreground/70">
        <Link
          href="/"
          className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          Back to home
        </Link>
      </p>
    </form>
  );
}

export default function SignInPage() {
  return (
    <WelcomeLayout hero={<SignInHero />}>
      <Suspense
        fallback={
          <div className="auth-surface p-8 text-sm text-muted-foreground">
            Loading…
          </div>
        }
      >
        <SignInForm />
      </Suspense>
    </WelcomeLayout>
  );
}
