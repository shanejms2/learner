"use client";

import type { ReactNode } from "react";

import { AmbientBackground } from "@/components/ambient-background";
import { WelcomeNav } from "@/components/welcome-nav";
import { cn } from "@/lib/utils";

type WelcomeLayoutProps = {
  children: ReactNode;
  hero: ReactNode;
  className?: string;
};

export function WelcomeLayout({ children, hero, className }: WelcomeLayoutProps) {
  return (
    <div className={cn("relative min-h-screen bg-background", className)}>
      <AmbientBackground />
      <WelcomeNav />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pb-16 pt-4 sm:gap-12 sm:px-6 lg:flex-row lg:items-start lg:gap-14 lg:pt-8">
        <div className="flex flex-1 flex-col justify-center lg:sticky lg:top-20 lg:max-w-md lg:pt-4">
          {hero}
        </div>
        <div className="flex w-full flex-1 flex-col justify-center lg:max-w-md">
          {children}
        </div>
      </div>
    </div>
  );
}
