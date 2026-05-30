"use client";

import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

type TagBackfillProgressProps = {
  current: number;
  total: number;
  deckTitle: string;
  className?: string;
};

export function TagBackfillProgress({
  current,
  total,
  deckTitle,
  className,
}: TagBackfillProgressProps) {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;

  return (
    <div
      className={cn(
        "rounded-xl border border-primary/30 bg-card/80 p-4 shadow-sm ring-1 ring-primary/15",
        className
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-foreground">
              Tagging decks… {current} of {total}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              <span className="text-foreground/80">{deckTitle}</span>
            </p>
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            About 10–15 seconds per deck · reusing your existing tags when they
            match
          </p>
        </div>
      </div>
    </div>
  );
}
