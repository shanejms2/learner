"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { TopicReadView } from "@/components/topic-read-view";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";
import { redirectIfUnauthorized } from "@/lib/auth";
import type { CardRow } from "@/lib/card-types";
import type { Tag, TagWithCount } from "@/lib/tag-types";
import { useRequireAuth } from "@/hooks/use-require-auth";

type Topic = {
  id: string;
  title: string;
  description: string | null;
  card_type: string;
  created_at: string;
  cards_count: number;
  due_count: number;
  tags?: Tag[];
};

export default function TopicDetailPageInner() {
  const { ready } = useRequireAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params?.id;

  const [topic, setTopic] = useState<Topic | null>(null);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [description, setDescription] = useState("");
  const [memoryHook, setMemoryHook] = useState<string | null>(null);
  const [deckTags, setDeckTags] = useState<Tag[]>([]);
  const [allTags, setAllTags] = useState<TagWithCount[]>([]);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [tRes, cRes, tagsRes] = await Promise.all([
        apiFetch(`/api/topics/${id}`),
        apiFetch(`/api/topics/${id}/cards`),
        apiFetch("/api/tags"),
      ]);
      if (
        redirectIfUnauthorized(tRes) ||
        redirectIfUnauthorized(cRes) ||
        redirectIfUnauthorized(tagsRes)
      ) {
        return;
      }
      if (!tRes.ok || !cRes.ok) {
        throw new Error(await tRes.text());
      }
      const topicData = (await tRes.json()) as Topic;
      const cardData = (await cRes.json()) as CardRow[];
      setTopic(topicData);
      setCards(cardData);
      setDeckTags(topicData.tags ?? []);
      if (tagsRes.ok) {
        setAllTags((await tagsRes.json()) as TagWithCount[]);
      }

      const desc =
        topicData.description?.trim() ||
        cardData[0]?.back ||
        "Learner is still writing the explanation for this.";
      setDescription(desc);

      const hook =
        cardData.find((c) => c.memory_hook?.trim())?.memory_hook?.trim() ??
        null;
      setMemoryHook(hook);
    } catch (e) {
      toast.error("Could not load this", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (ready) {
      void load();
    }
  }, [load, ready]);

  // Legacy ?edit=1 links → single deck page
  useEffect(() => {
    if (!id || searchParams.get("edit") !== "1") return;
    router.replace(`/topics/${id}`);
  }, [id, router, searchParams]);

  const nextDueAt = useMemo(() => {
    const dates = cards
      .map((c) => c.next_review_at)
      .filter((d): d is string => Boolean(d));
    if (dates.length === 0) return null;
    return dates.sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime()
    )[0];
  }, [cards]);

  function handleDescriptionUpdated(desc: string, hook: string | null) {
    setDescription(desc);
    if (hook !== null) {
      setMemoryHook(hook.trim() || null);
    }
    if (topic) {
      setTopic({ ...topic, description: desc });
    }
  }

  if (!id || !ready) {
    return null;
  }

  return (
    <AppShell
      eyebrow="Deck"
      title={topic?.title ?? "Loading…"}
      titleClassName="text-display"
    >
      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : (
        <TopicReadView
          topicId={id}
          description={description}
          memoryHook={memoryHook}
          tags={deckTags}
          allTags={allTags}
          cards={cards}
          nextDueAt={nextDueAt}
          onCardsChange={setCards}
          onReload={() => void load()}
          onTagsUpdated={setDeckTags}
          onDescriptionUpdated={handleDescriptionUpdated}
        />
      )}
    </AppShell>
  );
}
