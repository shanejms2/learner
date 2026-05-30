"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { GuestHome } from "@/components/guest-home";
import { LearnPendingList } from "@/components/learn-pending-list";
import { LearnPrompt } from "@/components/learn-prompt";
import { DeckCreatedDialog } from "@/components/deck-created-dialog";
import { LearnRecentGrid } from "@/components/learn-recent-grid";
import { apiFetch } from "@/lib/api";
import { type AuthUser, fetchMe, redirectIfUnauthorized } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/http-error";
import {
  CURIOSITY_PLACEHOLDERS,
  LEARN_EXAMPLE_CHIPS,
} from "@/lib/learn-prompts";
import {
  dedupeRecentLearnResults,
  topicToLearnResult,
  type TopicListItem,
} from "@/lib/topic-to-learn-result";
import type { LearnResult } from "@/lib/types";

const MAX_RECENT = 6;

type PendingLearn = { id: string; input: string };

export default function Home() {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [pendingJobs, setPendingJobs] = useState<PendingLearn[]>([]);
  const [recentItems, setRecentItems] = useState<LearnResult[]>([]);
  const [draftPreview, setDraftPreview] = useState("");
  const [createdDeckQueue, setCreatedDeckQueue] = useState<LearnResult[]>([]);
  const [createdDialogOpen, setCreatedDialogOpen] = useState(false);

  const createdDeck = createdDeckQueue[0] ?? null;

  useEffect(() => {
    let cancelled = false;
    fetchMe().then((me) => {
      if (!cancelled) setUser(me);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const res = await apiFetch("/api/topics");
      if (redirectIfUnauthorized(res) || !res.ok) {
        return;
      }
      const topics = (await res.json()) as TopicListItem[];
      setRecentItems(
        dedupeRecentLearnResults(
          topics.filter((t) => t.title.trim()).map(topicToLearnResult),
          MAX_RECENT
        )
      );
    } catch {
      // Leave blank when topics cannot be loaded.
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadRecent();
    }
  }, [user, loadRecent]);

  useEffect(() => {
    setCreatedDialogOpen(createdDeckQueue.length > 0);
  }, [createdDeckQueue.length]);

  function onLearn(input: string) {
    const id = crypto.randomUUID();
    setPendingJobs((prev) => [{ id, input }, ...prev]);
    setDraftPreview("");

    void (async () => {
      try {
        const res = await apiFetch("/api/learn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input }),
        });
        if (redirectIfUnauthorized(res)) {
          return;
        }
        if (!res.ok) {
          throw new Error(
            await apiErrorMessage(
              res,
              "Could not create this lesson. Please try again."
            )
          );
        }
        const data = (await res.json()) as LearnResult;
        toast.success(data.message);
        setRecentItems((prev) =>
          dedupeRecentLearnResults(
            [data, ...prev.filter((r) => r.topic.id !== data.topic.id)],
            MAX_RECENT
          )
        );
        setCreatedDeckQueue((prev) => [...prev, data]);
      } catch (err) {
        toast.error("Could not create this", {
          description: err instanceof Error ? err.message : "Unknown error",
        });
      } finally {
        setPendingJobs((prev) => prev.filter((job) => job.id !== id));
      }
    })();
  }

  if (user === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading…
      </main>
    );
  }

  if (!user) {
    return <GuestHome />;
  }

  return (
    <AppShell
      compact
      hideTitle
      title="Learner"
    >
      <section className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-2 sm:py-4">
        <div className="flex flex-col gap-3 text-center sm:text-left">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground/65">
            Learn by explaining
          </p>
          <h1 className="font-heading text-[1.75rem] font-medium leading-[1.2] tracking-tight text-foreground sm:text-[2rem]">
            {draftPreview.trim()
              ? `Let's understand “${draftPreview.trim().slice(0, 48)}${draftPreview.length > 48 ? "…" : ""}”`
              : "What are you curious about?"}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground/80">
            Start a new deck from anything you&apos;re curious about. Open{" "}
            <Link
              href="/topics"
              className="text-foreground/90 underline decoration-border underline-offset-2 hover:decoration-foreground"
            >
              Decks
            </Link>{" "}
            to browse everything you&apos;ve built.
          </p>
        </div>

        <LearnPrompt
          variant="hero"
          onSubmit={onLearn}
          blockWhileLoading={false}
          rotatingPlaceholders={CURIOSITY_PLACEHOLDERS}
          examples={[...LEARN_EXAMPLE_CHIPS]}
          submitLabel="Begin learning"
          className="text-left"
          onDraftChange={setDraftPreview}
        />

        <LearnPendingList
          pending={pendingJobs.map((job) => ({
            id: job.id,
            label: job.input,
          }))}
        />
      </section>

      <LearnRecentGrid items={recentItems} />

      <DeckCreatedDialog
        open={createdDialogOpen}
        onOpenChange={(open) => {
          if (open) {
            setCreatedDialogOpen(true);
            return;
          }
          setCreatedDeckQueue((prev) => prev.slice(1));
        }}
        result={createdDeck}
      />
    </AppShell>
  );
}
