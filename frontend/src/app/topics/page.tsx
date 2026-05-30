"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { LearnPrompt } from "@/components/learn-prompt";
import { TagBackfillProgress } from "@/components/tag-backfill-progress";
import {
  TagFilterBar,
  type TagFilter,
} from "@/components/tag-filter-bar";
import { TagManagePanel } from "@/components/tag-manage-panel";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { TopicListCard, type TopicListItem } from "@/components/topic-list-card";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { redirectIfUnauthorized } from "@/lib/auth";
import { useRequireAuth } from "@/hooks/use-require-auth";
import {
  CURIOSITY_PLACEHOLDERS,
  LEARN_EXAMPLE_CHIPS,
} from "@/lib/learn-prompts";
import {
  setSkipDeleteTopicConfirm,
  shouldSkipDeleteTopicConfirm,
} from "@/lib/confirm-prefs";
import { dedupeTopicsByTitle } from "@/lib/topic-to-learn-result";
import type { TagWithCount } from "@/lib/tag-types";
import type { LearnResult } from "@/lib/types";

type Topic = TopicListItem & {
  card_type: string;
  created_at: string;
};

function topicsQuery(filter: TagFilter): string {
  if (filter === "untagged") {
    return "/api/topics?untagged=true";
  }
  if (typeof filter === "object" && "tagId" in filter) {
    return `/api/topics?tag_id=${encodeURIComponent(filter.tagId)}`;
  }
  return "/api/topics";
}

export default function TopicsPage() {
  const { ready } = useRequireAuth();
  const router = useRouter();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [allTags, setAllTags] = useState<TagWithCount[]>([]);
  const [filter, setFilter] = useState<TagFilter>("all");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [creatingLabel, setCreatingLabel] = useState("");
  const [manageOpen, setManageOpen] = useState(false);
  const [untaggedCount, setUntaggedCount] = useState(0);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillProgress, setBackfillProgress] = useState<{
    current: number;
    total: number;
    title: string;
  } | null>(null);
  const [topicDeleteOpen, setTopicDeleteOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TopicListItem | null>(null);
  const [deletingTopicId, setDeletingTopicId] = useState<string | null>(null);

  const displayTopics = useMemo(
    () => dedupeTopicsByTitle(topics.filter((t) => t.title.trim())),
    [topics]
  );

  const loadTags = useCallback(async () => {
    try {
      const res = await apiFetch("/api/tags");
      if (redirectIfUnauthorized(res) || !res.ok) {
        return;
      }
      setAllTags((await res.json()) as TagWithCount[]);
    } catch {
      // Tags are optional for the page shell.
    }
  }, []);

  const loadUntaggedCount = useCallback(async () => {
    try {
      const res = await apiFetch("/api/topics?untagged=true");
      if (redirectIfUnauthorized(res) || !res.ok) {
        return;
      }
      const data = (await res.json()) as Topic[];
      setUntaggedCount(data.length);
    } catch {
      setUntaggedCount(0);
    }
  }, []);

  const loadTopics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(topicsQuery(filter));
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(await res.text());
      }
      setTopics(await res.json());
      void loadUntaggedCount();
    } catch (e) {
      toast.error("Could not load your decks", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [filter, loadUntaggedCount]);

  useEffect(() => {
    if (ready) {
      void loadTags();
    }
  }, [loadTags, ready]);

  useEffect(() => {
    if (ready) {
      void loadTopics();
    }
  }, [loadTopics, ready]);

  async function onLearn(input: string) {
    setCreatingLabel(input);
    setCreating(true);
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
        throw new Error(await res.text());
      }
      const data = (await res.json()) as LearnResult;
      toast.success(data.message);
      void loadTags();
      router.push(`/topics/${data.topic.id}`);
    } catch (err) {
      toast.error("Could not create this", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setCreating(false);
    }
  }

  function onTagsChanged() {
    void loadTags();
    void loadTopics();
  }

  function requestDeleteTopic(topic: TopicListItem) {
    if (shouldSkipDeleteTopicConfirm()) {
      void performDeleteTopic(topic);
      return;
    }
    setPendingDelete(topic);
    setTopicDeleteOpen(true);
  }

  async function performDeleteTopic(topic: TopicListItem) {
    setDeletingTopicId(topic.id);
    try {
      const res = await apiFetch(`/api/topics/${topic.id}`, {
        method: "DELETE",
      });
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(await res.text());
      }
      toast.success("Deck deleted");
      setTopics((prev) => prev.filter((t) => t.id !== topic.id));
      void loadUntaggedCount();
      void loadTags();
    } catch (err) {
      toast.error("Could not delete this deck", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setDeletingTopicId(null);
      setPendingDelete(null);
    }
  }

  async function confirmDeleteTopic({
    dontShowAgain,
  }: {
    dontShowAgain: boolean;
  }) {
    if (!pendingDelete) return;
    if (dontShowAgain) {
      setSkipDeleteTopicConfirm(true);
    }
    setTopicDeleteOpen(false);
    await performDeleteTopic(pendingDelete);
  }

  async function backfillUntagged() {
    setBackfilling(true);
    setBackfillProgress(null);
    try {
      const listRes = await apiFetch("/api/topics?untagged=true");
      if (redirectIfUnauthorized(listRes)) {
        return;
      }
      if (!listRes.ok) {
        throw new Error(await listRes.text());
      }
      const untagged = (await listRes.json()) as Topic[];
      if (untagged.length === 0) {
        toast.message("No decks need tagging");
        return;
      }

      let tagged = 0;
      let skipped = 0;
      const total = untagged.length;

      for (let i = 0; i < untagged.length; i++) {
        const deck = untagged[i];
        setBackfillProgress({
          current: i + 1,
          total,
          title: deck.title,
        });

        const res = await apiFetch(`/api/topics/${deck.id}/auto-tag`, {
          method: "POST",
        });
        if (redirectIfUnauthorized(res)) {
          return;
        }
        if (!res.ok) {
          skipped += 1;
          continue;
        }
        const updated = (await res.json()) as Topic;
        if (updated.tags && updated.tags.length > 0) {
          tagged += 1;
        } else {
          skipped += 1;
        }
      }

      if (tagged === 0) {
        toast.message("Could not tag any decks", {
          description: "Check that OpenRouter is configured on the server.",
        });
      } else {
        toast.success(
          `Tagged ${tagged} deck${tagged === 1 ? "" : "s"}`,
          {
            description:
              skipped > 0
                ? `${skipped} skipped or returned no tags.`
                : "Reused your existing tags when they matched.",
          }
        );
      }
      onTagsChanged();
    } catch (err) {
      toast.error("Could not auto-tag decks", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBackfilling(false);
      setBackfillProgress(null);
    }
  }

  const emptyLabel =
    filter === "untagged"
      ? "No untagged decks"
      : typeof filter === "object"
        ? "No decks with this tag"
        : "Nothing here yet";

  if (!ready) {
    return (
      <AppShell eyebrow="Decks" title="Your decks">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </AppShell>
    );
  }

  return (
    <AppShell
      eyebrow="Decks"
      title="Your decks"
      description="Each new topic starts with one practice question. Add more anytime from inside a deck."
    >
      <LearnPrompt
        onSubmit={onLearn}
        loading={creating}
        progressLabel={creating ? creatingLabel : undefined}
        rotatingPlaceholders={CURIOSITY_PLACEHOLDERS}
        examples={[...LEARN_EXAMPLE_CHIPS]}
        submitLabel="Begin learning"
      />

      <section className="mt-2 flex flex-col gap-4 border-t border-border/40 pt-8">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-lg font-medium tracking-tight text-foreground">
            All decks
          </h2>
          <p className="text-sm text-muted-foreground/80">
            Filter by tag, or open a deck to edit and practice.
          </p>
        </div>

        <TagFilterBar
          tags={allTags}
          filter={filter}
          onFilterChange={setFilter}
          onManageTags={() => setManageOpen(true)}
        />

        {untaggedCount > 0 || backfilling ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium text-foreground">
                  {backfilling && backfillProgress
                    ? `Tagging deck ${backfillProgress.current} of ${backfillProgress.total}…`
                    : `${untaggedCount} deck${untaggedCount === 1 ? "" : "s"} without tags`}
                </p>
                <p className="text-xs text-muted-foreground">
                  Auto-tag uses AI and reuses your existing labels when they mean
                  the same thing (no duplicate French / french / French language).
                </p>
              </div>
              <Button
                type="button"
                variant="cta"
                className="shrink-0"
                disabled={backfilling}
                onClick={() => void backfillUntagged()}
              >
                {backfilling ? (
                  <Loader2 data-icon="inline-start" className="animate-spin" />
                ) : (
                  <Sparkles data-icon="inline-start" className="size-4" />
                )}
                {backfilling ? "Tagging…" : "Tag untagged decks"}
              </Button>
            </div>
            {backfilling && backfillProgress ? (
              <TagBackfillProgress
                current={backfillProgress.current}
                total={backfillProgress.total}
                deckTitle={backfillProgress.title}
              />
            ) : null}
          </div>
        ) : null}

        <TagManagePanel
          open={manageOpen}
          onClose={() => setManageOpen(false)}
          onChanged={onTagsChanged}
        />

        {loading ? (
          <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="min-h-[10.5rem] rounded-xl" />
            <Skeleton className="min-h-[10.5rem] rounded-xl" />
            <Skeleton className="min-h-[10.5rem] rounded-xl" />
          </div>
        ) : displayTopics.length === 0 ? (
          <Card className="border-dashed bg-card/50">
            <CardHeader>
              <CardTitle className="text-base">{emptyLabel}</CardTitle>
              <CardDescription>
                {filter === "all"
                  ? "Pick a suggestion above or type something you want to understand."
                  : "Try another tag, or create a new deck above."}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <ul className="grid auto-rows-fr gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayTopics.map((t) => (
              <li key={t.id} className="flex min-h-0">
                <TopicListCard
                  topic={t}
                  className="w-full"
                  deleting={deletingTopicId === t.id}
                  onDelete={requestDeleteTopic}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDeleteDialog
        open={topicDeleteOpen}
        onOpenChange={(open) => {
          setTopicDeleteOpen(open);
          if (!open) setPendingDelete(null);
        }}
        title={
          pendingDelete
            ? `Delete “${pendingDelete.title}”?`
            : "Delete this deck?"
        }
        description="All questions, practice history, and tags for this deck will be removed. This cannot be undone."
        confirmLabel="Delete deck"
        loading={deletingTopicId !== null}
        onConfirm={confirmDeleteTopic}
      />
    </AppShell>
  );
}
