import Link from "next/link";

import { LearnResultCard } from "@/components/learn-result-card";
import type { LearnResult } from "@/lib/types";

export function LearnRecentGrid({ items }: { items: LearnResult[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className="mt-2 flex flex-col gap-5 border-t border-border/40 pt-10">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-medium tracking-tight text-foreground">
          Recent decks
        </h2>
        <p className="text-sm text-muted-foreground/80">
          Pick up where you left off — or{" "}
          <Link
            href="/topics"
            className="text-foreground/90 underline decoration-border underline-offset-2 hover:decoration-foreground"
          >
            view all decks
          </Link>
          .
        </p>
      </div>
      <ul className="grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((result) => (
          <li key={result.topic.id} className="flex min-h-0">
            <LearnResultCard result={result} className="h-full w-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
