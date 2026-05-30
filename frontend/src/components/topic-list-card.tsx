"use client";

import Link from "next/link";
import { ArrowRight, Loader2, Trash2 } from "lucide-react";

import { TagChip } from "@/components/tag-chip";
import { Button } from "@/components/ui/button";
import type { Tag } from "@/lib/tag-types";
import { cn } from "@/lib/utils";

export type TopicListItem = {
  id: string;
  title: string;
  description: string | null;
  cards_count: number;
  due_count: number;
  tags?: Tag[];
};

export function TopicListCard({
  topic,
  className,
  onDelete,
  deleting = false,
}: {
  topic: TopicListItem;
  className?: string;
  onDelete?: (topic: TopicListItem) => void;
  deleting?: boolean;
}) {
  const preview =
    topic.description?.trim() ||
    "Open to read the explanation and practice explaining it back.";

  return (
    <article
      className={cn(
        "progress-card group relative flex h-full min-h-[10.5rem] flex-col rounded-xl border border-border/50 bg-card/80",
        className
      )}
    >
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn(
            "absolute top-2 right-2 z-10 text-muted-foreground",
            "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
            "hover:bg-destructive/10 hover:text-destructive"
          )}
          disabled={deleting}
          aria-label={`Delete ${topic.title}`}
          title="Delete deck"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDelete(topic);
          }}
        >
          {deleting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Trash2 className="size-4" />
          )}
        </Button>
      ) : null}

      <Link
        href={`/topics/${topic.id}`}
        className="flex min-h-0 flex-1 flex-col p-4 pr-10"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <h3 className="line-clamp-2 font-heading text-base font-medium leading-snug tracking-tight text-foreground">
            {topic.title}
          </h3>
          <p className="line-clamp-3 min-h-[3.75rem] flex-1 text-sm leading-relaxed text-muted-foreground/85">
            {preview}
          </p>
          {topic.tags && topic.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {topic.tags.map((tag) => (
                <TagChip key={tag.id} name={tag.name} className="text-[10px]" />
              ))}
            </div>
          ) : null}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/40 pt-3">
          <p className="text-xs text-muted-foreground/70">
            {topic.cards_count} question{topic.cards_count === 1 ? "" : "s"}
            {topic.due_count > 0 ? (
              <span className="text-pass"> · {topic.due_count} due</span>
            ) : null}
          </p>
          <ArrowRight
            className="size-4 shrink-0 text-muted-foreground/40 transition-[transform,opacity] group-hover:translate-x-0.5 group-hover:text-foreground/80"
            aria-hidden
          />
        </div>
      </Link>
    </article>
  );
}
