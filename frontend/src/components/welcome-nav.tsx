"use client";

import Image from "next/image";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function WelcomeNav({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        "relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6",
        className
      )}
    >
      <Link href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-card/50">
          <Image
            src="/logo.png"
            alt=""
            width={32}
            height={32}
            className="size-8 object-contain"
            priority
          />
        </span>
        <span className="font-heading text-[0.9375rem] font-semibold tracking-tight text-foreground">
          Learner
        </span>
      </Link>
      <Link
        href="/sign-in"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        Sign in
      </Link>
    </header>
  );
}
