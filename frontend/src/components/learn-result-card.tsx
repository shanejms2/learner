"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TagChip } from "@/components/tag-chip";
import type { LearnResult } from "@/lib/types";
import { cn } from "@/lib/utils";

function practiceReadiness(due: number, total: number): {
  label: string;
  pct: number;
  tone: "ready" | "building" | "fresh";
} {
  if (total <= 0) {
    return { label: "Building", pct: 12, tone: "fresh" };
  }
  const ratio = due / total;
  if (due > 0) {
    return {
      label: "Ready to practice",
      pct: Math.min(100, Math.round(40 + ratio * 60)),
      tone: "ready",
    };
  }
  return {
    label: "Memory strengthening",
    pct: Math.max(18, Math.round(70 - total * 4)),
    tone: "building",
  };
}

export function LearnResultCard({
  result,
  className,
}: {
  result: LearnResult;
  className?: string;
}) {
  const router = useRouter();
  const { topic, cards_created, message } = result;
  const preview =
    topic.description?.trim() ||
    message ||
    "Your lesson is ready — open it to deepen your understanding.";

  const readiness = practiceReadiness(topic.due_count, topic.cards_count);
  const barColor =
    readiness.tone === "ready"
      ? "bg-pass"
      : readiness.tone === "building"
        ? "bg-primary/60"
        : "bg-muted-foreground/40";

  function goToDeck() {
    router.push(`/topics/${topic.id}`);
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={goToDeck}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goToDeck();
        }
      }}
      className={cn(
        "progress-card flex h-full cursor-pointer flex-col rounded-xl border border-border/50 bg-card/80 p-4 text-left shadow-sm transition-colors",
        "hover:border-border hover:bg-card",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <div className="mb-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground/65">
            {readiness.label}
          </p>
          {topic.due_count > 0 ? (
            <span className="rounded-full bg-pass/15 px-2 py-0.5 text-[10px] font-medium text-pass">
              {topic.due_count} due
            </span>
          ) : null}
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted/50">
          <div
            className={cn("h-full rounded-full transition-all duration-500", barColor)}
            style={{ width: `${readiness.pct}%` }}
          />
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="font-heading text-lg font-medium tracking-tight text-foreground">
          {topic.title}
        </h3>
        <p className="line-clamp-3 min-h-[3.75rem] text-sm leading-relaxed text-pretty break-words text-muted-foreground/90">
          {preview}
        </p>
        <p className="text-xs text-muted-foreground/70">
          {cards_created} question{cards_created === 1 ? "" : "s"} · explain to
          remember
        </p>
        {topic.tags && topic.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-1">
            {topic.tags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} className="text-[10px]" />
            ))}
          </div>
        ) : null}
      </div>

      <div
        className="mt-auto flex flex-wrap gap-2 pt-4"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Link href={`/review?topic=${topic.id}&all=1`}>
          <Button variant="cta" size="sm" className="active:scale-[0.98]">
            Practice
            <ArrowRight data-icon="inline-end" />
          </Button>
        </Link>
      </div>
    </article>
  );
}
