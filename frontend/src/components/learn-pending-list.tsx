"use client";

import { useEffect, useRef } from "react";

import { LearnProgressPanel } from "@/components/learn-creating-card";
export type LearnPendingItem = { id: string; label: string };

export function LearnPendingList({ pending }: { pending: LearnPendingItem[] }) {
  const newestRef = useRef<HTMLLIElement>(null);
  const newestId = pending[0]?.id;

  useEffect(() => {
    if (newestId && newestRef.current) {
      newestRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [newestId]);

  if (pending.length === 0) {
    return null;
  }

  return (
    <section className="mt-4 flex w-full flex-col gap-3 text-left">
      <h2 className="text-sm font-medium text-muted-foreground">Creating now</h2>
      <ul className="flex flex-col gap-3">
        {pending.map((job, index) => (
          <li
            key={job.id}
            ref={index === 0 ? newestRef : undefined}
            className="overflow-hidden rounded-xl border border-primary/30 bg-card shadow-sm ring-1 ring-primary/15"
          >
            <LearnProgressPanel label={job.label} className="border-t-0" />
          </li>
        ))}
      </ul>
    </section>
  );
}
