"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const DEFAULT_STEPS = [
  "Understanding what you want to learn…",
  "Choosing the best way to teach it…",
  "Writing your practice question…",
] as const;

/** Roughly matches typical /api/learn latency */
const DEFAULT_ESTIMATED_MS = 18_000;

function stepForElapsed(ms: number, stepCount: number, estimatedMs: number): number {
  const segment = estimatedMs / stepCount;
  const idx = Math.floor(ms / segment);
  return Math.min(stepCount - 1, Math.max(0, idx));
}

export function LearnProgressPanel({
  label,
  className,
  title = "Creating your lesson",
  steps = DEFAULT_STEPS,
  estimatedMs = DEFAULT_ESTIMATED_MS,
  durationHint = "usually 10–20 seconds",
}: {
  label: string;
  className?: string;
  title?: string;
  steps?: readonly string[];
  estimatedMs?: number;
  durationHint?: string;
}) {
  const [elapsed, setElapsed] = useState(0);
  const stepList = steps.length > 0 ? steps : DEFAULT_STEPS;

  useEffect(() => {
    const start = Date.now();
    const tick = window.setInterval(() => {
      setElapsed(Date.now() - start);
    }, 150);
    return () => window.clearInterval(tick);
  }, [label]);

  const step = stepForElapsed(elapsed, stepList.length, estimatedMs);
  const progressPct = Math.min(92, (elapsed / estimatedMs) * 92);

  return (
    <div
      className={cn(
        "border-t border-border/80 bg-muted/25 px-5 py-4 text-left",
        className
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="truncate text-sm text-muted-foreground">
              <span className="text-foreground/80">{label}</span>
            </p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground transition-opacity duration-300">
          {stepList[step]}
        </p>
        <div className="space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Step {step + 1} of {stepList.length} · {durationHint}
          </p>
        </div>
      </div>
    </div>
  );
}
