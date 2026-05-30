"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, X } from "lucide-react";

import { TagChip } from "@/components/tag-chip";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiFetch } from "@/lib/api";
import type { CardRow } from "@/lib/card-types";
import type { LearnResult } from "@/lib/types";

type DeckCreatedDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: LearnResult | null;
};

export function DeckCreatedDialog({
  open,
  onOpenChange,
  result,
}: DeckCreatedDialogProps) {
  const router = useRouter();
  const [cards, setCards] = useState<CardRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadCards = useCallback(async () => {
    if (!result?.topic.id) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/topics/${result.topic.id}/cards`);
      if (res.ok) {
        setCards((await res.json()) as CardRow[]);
      }
    } finally {
      setLoading(false);
    }
  }, [result?.topic.id]);

  useEffect(() => {
    if (open && result) {
      void loadCards();
    } else {
      setCards([]);
    }
  }, [open, result, loadCards]);

  if (!result) {
    return null;
  }

  const { topic, message, cards_created } = result;
  const preview =
    topic.description?.trim() ||
    message ||
    "Your deck is ready — review the question, then practice explaining it.";

  function openDeck() {
    onOpenChange(false);
    router.push(`/topics/${topic.id}`);
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-h-[min(90vh,720px)] overflow-y-auto sm:max-w-lg">
        <AlertDialogHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/70">
                Deck created
              </p>
              <AlertDialogTitle className="text-left text-xl font-medium">
                {topic.title}
              </AlertDialogTitle>
            </div>
            <AlertDialogCancel
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label="Close"
            >
              <X className="size-4" />
            </AlertDialogCancel>
          </div>
          <AlertDialogDescription className="text-left text-pretty leading-relaxed">
            {preview}
          </AlertDialogDescription>
          {topic.tags && topic.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {topic.tags.map((tag) => (
                <TagChip key={tag.id} name={tag.name} />
              ))}
            </div>
          ) : null}
        </AlertDialogHeader>

        <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/15 p-4">
          <p className="text-label">
            {cards_created} question{cards_created === 1 ? "" : "s"} ready
          </p>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : cards.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-foreground">
                You&apos;ll be asked
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {cards[0].front}
              </p>
              <p className="text-sm font-medium text-foreground pt-2">
                Reference answer
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {cards[0].back}
              </p>
            </div>
          ) : null}
        </div>

        <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:justify-start">
          <Button variant="cta" onClick={openDeck}>
            View &amp; edit deck
            <ArrowRight data-icon="inline-end" />
          </Button>
          <Link href={`/review?topic=${topic.id}&all=1`} onClick={() => onOpenChange(false)}>
            <Button variant="outline">Practice now</Button>
          </Link>
          <AlertDialogCancel className="sm:ml-auto">Close</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
