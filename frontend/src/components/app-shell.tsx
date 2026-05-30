"use client";

import type React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home,
  Layers,
  ListChecks,
  LogOut,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { type AuthUser, fetchMe, signOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

const navItems: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/topics", label: "Decks", icon: Layers },
  { href: "/review", label: "Practice", icon: ListChecks },
];

export function AppShell({
  eyebrow,
  title,
  description,
  actions,
  titleClassName,
  hideTitle,
  compact = false,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  titleClassName?: string;
  hideTitle?: boolean;
  /** Tighter header for focused workspace pages (e.g. Practice) */
  compact?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMe().then((me) => {
      if (!cancelled) {
        setUser(me);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  async function onSignOut() {
    await signOut();
    setUser(null);
    router.push("/");
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-background">
      <div
        className={cn(
          "mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6 lg:px-8",
          compact ? "gap-5 py-4 sm:py-5" : "gap-8 py-6"
        )}
      >
        <header
          className={cn(
            "flex flex-col rounded-2xl border border-border shadow-sm",
            compact
              ? "gap-3 border-border/50 bg-card/40 p-3 sm:p-4"
              : "gap-6 bg-card/70 p-4 sm:p-6"
          )}
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <Link href="/" className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
                <Image
                  src="/logo.png"
                  alt=""
                  width={36}
                  height={36}
                  className="size-9 object-contain"
                  priority
                />
              </span>
              <span className="flex flex-col">
                <span className="font-heading text-base font-semibold leading-none">
                  Learner
                </span>
                <span className="text-xs text-muted-foreground">
                  Learn by explaining
                </span>
              </span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center gap-2">
              {navItems.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      buttonVariants({
                        variant: active ? "secondary" : "ghost",
                        size: "sm",
                      }),
                      active &&
                        "ring-1 ring-border bg-secondary/80 shadow-sm"
                    )}
                  >
                    <Icon data-icon="inline-start" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            {user ? (
              <div className="flex items-center gap-2 border-l border-border pl-2">
                <span className="hidden max-w-[12rem] truncate text-xs text-muted-foreground sm:inline">
                  {user.email}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onSignOut}
                >
                  <LogOut data-icon="inline-start" />
                  Sign out
                </Button>
              </div>
            ) : (
              <Link
                href="/sign-in"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Sign in
              </Link>
            )}
            </div>
          </div>

          {(hideTitle && compact && !actions && !description && !(eyebrow && !compact)) ? null : (
          <div
            className={cn(
              "flex flex-col md:flex-row md:items-center md:justify-between",
              compact ? "gap-2" : "gap-4 md:items-end"
            )}
          >
            <div className={cn("flex flex-col", compact ? "gap-1" : "max-w-3xl gap-3")}>
              {eyebrow && !compact ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{eyebrow}</Badge>
                </div>
              ) : null}
              <div className="flex flex-col gap-2">
                {!hideTitle ? (
                  <h1
                    className={cn(
                      compact
                        ? "font-heading text-lg font-medium tracking-tight text-muted-foreground sm:text-xl"
                        : "font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl",
                      titleClassName
                    )}
                  >
                    {title}
                  </h1>
                ) : null}
                {description && !compact ? (
                  <p className="max-w-2xl text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
                    {description}
                  </p>
                ) : null}
              </div>
            </div>
            {actions ? (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {actions}
              </div>
            ) : null}
          </div>
          )}
        </header>

        {children}
      </div>
    </main>
  );
}

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  helper?: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="font-heading text-2xl font-semibold tracking-tight text-foreground">
            {value}
          </p>
          {helper ? (
            <p className="text-xs text-muted-foreground">{helper}</p>
          ) : null}
        </div>
        <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Icon data-icon="inline-start" />
        </span>
      </div>
    </div>
  );
}
