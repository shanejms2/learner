"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import type { CardRow } from "@/lib/card-types";
import { cn } from "@/lib/utils";

type TopicDeckCardProps = {
  card: CardRow;
  index: number;
  onSaved: (card: CardRow) => void;
  className?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
};

export function TopicDeckCard({
  card,
  index,
  onSaved,
  className,
  headerActions,
  footer,
}: TopicDeckCardProps) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setFront(card.front);
    setBack(card.back);
  }, [card.front, card.back, card.id]);

  const dirty =
    front.trim() !== card.front.trim() || back.trim() !== card.back.trim();

  async function save() {
    const nextFront = front.trim();
    const nextBack = back.trim();
    if (!nextFront || !nextBack) {
      toast.error("Question and answer cannot be empty");
      return;
    }
    if (!dirty) return;

    setSaving(true);
    try {
      const res = await apiFetch(`/api/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          front: nextFront,
          back: nextBack,
          memory_hook: card.memory_hook,
        }),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const updated = (await res.json()) as CardRow;
      onSaved(updated);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2000);
    } catch (err) {
      toast.error("Could not save changes", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <li
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border/80 bg-card/40 p-4 sm:p-5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-label pt-0.5">Question {index + 1}</p>
        <div className="flex items-center gap-2">
          {savedFlash ? (
            <span className="flex items-center gap-1 text-xs text-pass">
              <Check className="size-3.5" aria-hidden />
              Saved
            </span>
          ) : null}
          {headerActions}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`card-${card.id}-front`} className="text-sm font-medium">
          You&apos;ll be asked
        </Label>
        <Textarea
          id={`card-${card.id}-front`}
          value={front}
          onChange={(e) => setFront(e.target.value)}
          rows={3}
          className="resize-y text-base leading-snug"
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`card-${card.id}-back`} className="text-sm font-medium">
          Reference answer
        </Label>
        <p className="text-xs text-muted-foreground">
          Used to check your explanation in practice — edit if anything looks off.
        </p>
        <Textarea
          id={`card-${card.id}-back`}
          value={back}
          onChange={(e) => setBack(e.target.value)}
          rows={4}
          className="resize-y text-sm leading-relaxed"
        />
      </div>

      {card.memory_hook ? (
        <p className="text-sm italic text-muted-foreground">
          <span className="not-italic font-medium">Memory hook: </span>
          {card.memory_hook}
        </p>
      ) : null}

      {dirty ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="cta"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? (
              <Loader2 data-icon="inline-start" className="size-4 animate-spin" />
            ) : null}
            Save changes
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={() => {
              setFront(card.front);
              setBack(card.back);
            }}
          >
            Discard
          </Button>
        </div>
      ) : null}

      {footer}
    </li>
  );
}
