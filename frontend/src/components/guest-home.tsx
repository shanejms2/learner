"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { WelcomeLayout } from "@/components/welcome-layout";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button";

function GuestHero() {
  return (
    <div className="flex flex-col gap-6 text-center lg:text-left">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground/70">
        Learn by explaining
      </p>
      <h1 className="font-heading text-[2rem] font-medium leading-[1.12] tracking-tight text-foreground sm:text-[2.5rem]">
        Understand anything by teaching it back.
      </h1>
      <p className="text-pretty text-base leading-relaxed text-muted-foreground/90">
        A calm workspace for curiosity — explain ideas in your own words,
        strengthen memory, and build real understanding.
      </p>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
        <Link href="/sign-in" className={buttonVariants({ variant: "cta", size: "lg" })}>
          Continue with email
          <ArrowRight data-icon="inline-end" />
        </Link>
        <p className="text-xs text-muted-foreground/60">
          Free to start · no password
        </p>
      </div>
    </div>
  );
}

export function GuestHome() {
  return (
    <WelcomeLayout
      hero={<GuestHero />}
    >
      <div className="auth-surface flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-col gap-2">
          <h2 className="font-heading text-xl font-medium tracking-tight">
            How it works
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Capture something you want to understand. Explain it simply. Practice
            until it sticks.
          </p>
        </div>
        <ol className="flex flex-col gap-4 text-sm">
          {[
            {
              step: "1",
              title: "Wonder",
              body: "Name what confuses you or what you want to remember.",
            },
            {
              step: "2",
              title: "Explain",
              body: "Teach the idea in plain language — rough is fine.",
            },
            {
              step: "3",
              title: "Remember",
              body: "Practice brings ideas back when you need them.",
            },
          ].map((item) => (
            <li key={item.step} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted/50 text-xs font-medium text-muted-foreground">
                {item.step}
              </span>
              <span>
                <span className="font-medium text-foreground">{item.title}</span>
                <span className="mt-0.5 block text-muted-foreground">
                  {item.body}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <Link
          href="/sign-in"
          className={buttonVariants({
            variant: "outline",
            className: "w-full justify-center active:scale-[0.98]",
          })}
        >
          Continue to Learner
        </Link>
      </div>
    </WelcomeLayout>
  );
}
