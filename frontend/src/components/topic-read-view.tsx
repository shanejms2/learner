"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { AddQuestionPanel } from "@/components/add-question-panel";
import { CardChat } from "@/components/card-chat";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { ExplanationRefine } from "@/components/explanation-refine";
import { TopicDeckCard } from "@/components/topic-deck-card";
import { TopicTagsEditor } from "@/components/topic-tags-editor";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import type { CardRow } from "@/lib/card-types";
import type { Tag, TagWithCount } from "@/lib/tag-types";
import {
  setSkipDeleteQuestionConfirm,
  setSkipDeleteTopicConfirm,
  shouldSkipDeleteQuestionConfirm,
  shouldSkipDeleteTopicConfirm,
} from "@/lib/confirm-prefs";
import { formatNextDue } from "@/lib/format";

type TopicReadViewProps = {
  topicId: string;
  description: string;
  memoryHook: string | null;
  tags: Tag[];
  allTags: TagWithCount[];
  cards: CardRow[];
  nextDueAt: string | null;
  onCardsChange: (cards: CardRow[]) => void;
  onReload: () => void;
  onTagsUpdated: (tags: Tag[]) => void;
  onDescriptionUpdated: (description: string, memoryHook: string | null) => void;
};

export function TopicReadView({
  topicId,
  description,
  memoryHook,
  tags,
  allTags,
  cards,
  nextDueAt,
  onCardsChange,
  onReload,
  onTagsUpdated,
  onDescriptionUpdated,
}: TopicReadViewProps) {
  const router = useRouter();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [deletingCardId, setDeletingCardId] = useState<string | null>(null);
  const [deletingTopic, setDeletingTopic] = useState(false);
  const [cardDeleteOpen, setCardDeleteOpen] = useState(false);
  const [topicDeleteOpen, setTopicDeleteOpen] = useState(false);
  const [pendingCardId, setPendingCardId] = useState<string | null>(null);

  const count = cards.length;
  const questionLabel = `${count} practice question${count === 1 ? "" : "s"}`;
  const dueLabel = `next due ${formatNextDue(nextDueAt)}`;

  function handleCardSaved(updated: CardRow) {
    onCardsChange(
      cards.map((c) => (c.id === updated.id ? { ...c, ...updated } : c))
    );
  }

  function requestDeleteCard(cardId: string) {
    if (shouldSkipDeleteQuestionConfirm()) {
      void performDeleteCard(cardId);
      return;
    }
    setPendingCardId(cardId);
    setCardDeleteOpen(true);
  }

  async function performDeleteCard(cardId: string) {
    setDeletingCardId(cardId);
    try {
      const res = await apiFetch(`/api/cards/${cardId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      toast.success("Question removed");
      if (openChatId === cardId) {
        setOpenChatId(null);
      }
      onReload();
    } catch (err) {
      toast.error("Could not delete this question", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setDeletingCardId(null);
      setPendingCardId(null);
    }
  }

  async function confirmDeleteCard({
    dontShowAgain,
  }: {
    dontShowAgain: boolean;
  }) {
    if (!pendingCardId) return;
    if (dontShowAgain) {
      setSkipDeleteQuestionConfirm(true);
    }
    setCardDeleteOpen(false);
    await performDeleteCard(pendingCardId);
  }

  function requestDeleteTopic() {
    if (shouldSkipDeleteTopicConfirm()) {
      void performDeleteTopic();
      return;
    }
    setTopicDeleteOpen(true);
  }

  async function performDeleteTopic() {
    setDeletingTopic(true);
    try {
      const res = await apiFetch(`/api/topics/${topicId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      toast.success("Deleted");
      router.push("/topics");
    } catch (err) {
      toast.error("Could not delete", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setDeletingTopic(false);
    }
  }

  async function confirmDeleteTopic({
    dontShowAgain,
  }: {
    dontShowAgain: boolean;
  }) {
    if (dontShowAgain) {
      setSkipDeleteTopicConfirm(true);
    }
    setTopicDeleteOpen(false);
    await performDeleteTopic();
  }

  return (
    <section className="flex flex-col gap-8">
      <p className="text-label -mt-2">
        {questionLabel} · {dueLabel}
      </p>

      <TopicTagsEditor
        topicId={topicId}
        tags={tags}
        allTags={allTags}
        onUpdated={onTagsUpdated}
      />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-lg font-medium tracking-tight text-foreground">
            Your deck
          </h2>
          <p className="text-sm text-muted-foreground/85">
            Review, edit, or remove questions — then practice when you&apos;re
            ready.
          </p>
        </div>

        {count === 0 ? (
          <p className="text-body rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
            No questions yet. Add one below.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {cards.map((c, i) => (
              <TopicDeckCard
                key={c.id}
                card={c}
                index={i}
                onSaved={handleCardSaved}
                headerActions={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    disabled={deletingCardId !== null}
                    aria-label="Delete question"
                    title="Delete question"
                    onClick={() => requestDeleteCard(c.id)}
                  >
                    {deletingCardId === c.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                }
                footer={
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-fit px-0"
                      onClick={() =>
                        setOpenChatId(openChatId === c.id ? null : c.id)
                      }
                    >
                      {openChatId === c.id
                        ? "Hide AI assist"
                        : "Ask AI to rewrite this card"}
                    </Button>
                    {openChatId === c.id ? (
                      <CardChat cardId={c.id} onUpdated={onReload} />
                    ) : null}
                  </>
                }
              />
            ))}
          </ul>
        )}

        <AddQuestionPanel topicId={topicId} onAdded={onReload} />
      </div>

      {count > 0 ? (
        <div className="border-t border-border/40 pt-2">
          <Link href={`/review?topic=${topicId}&all=1`}>
            <Button variant="cta" size="lg" className="h-11 px-6">
              Start practicing
              <ArrowRight data-icon="inline-end" />
            </Button>
          </Link>
        </div>
      ) : null}

      <div className="rounded-xl border border-border/60 bg-muted/10">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          onClick={() => setAboutOpen((o) => !o)}
          aria-expanded={aboutOpen}
        >
          <span className="text-sm font-medium text-foreground">
            About this topic
          </span>
          {aboutOpen ? (
            <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          )}
        </button>
        {aboutOpen ? (
          <div className="flex flex-col gap-3 border-t border-border/40 px-4 pb-4 pt-2">
            <ExplanationRefine
              topicId={topicId}
              description={description}
              onUpdated={onDescriptionUpdated}
            />
            {memoryHook ? (
              <p className="text-sm italic text-muted-foreground">
                <span className="not-italic font-medium">Memory hook: </span>
                {memoryHook}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="border-t border-border/40 pt-6">
        <Button
          type="button"
          variant="destructive"
          disabled={deletingTopic}
          onClick={() => requestDeleteTopic()}
        >
          {deletingTopic ? (
            <Loader2 data-icon="inline-start" className="animate-spin" />
          ) : (
            <Trash2 data-icon="inline-start" />
          )}
          Delete topic
        </Button>
      </div>

      <ConfirmDeleteDialog
        open={cardDeleteOpen}
        onOpenChange={(open) => {
          setCardDeleteOpen(open);
          if (!open) setPendingCardId(null);
        }}
        title="Delete this question?"
        confirmLabel="Delete"
        loading={deletingCardId !== null}
        onConfirm={confirmDeleteCard}
      />

      <ConfirmDeleteDialog
        open={topicDeleteOpen}
        onOpenChange={setTopicDeleteOpen}
        title="Delete this topic?"
        confirmLabel="Delete"
        loading={deletingTopic}
        onConfirm={confirmDeleteTopic}
      />
    </section>
  );
}
