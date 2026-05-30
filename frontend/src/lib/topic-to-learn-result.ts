import type { LearnResult } from "@/lib/types";

import type { Tag } from "@/lib/tag-types";

export type TopicListItem = {
  id: string;
  title: string;
  description: string | null;
  cards_count: number;
  due_count: number;
  tags?: Tag[];
};

export function topicToLearnResult(topic: TopicListItem): LearnResult {
  return {
    topic: {
      id: topic.id,
      title: topic.title,
      description: topic.description,
      cards_count: topic.cards_count,
      due_count: topic.due_count,
      tags: topic.tags,
    },
    cards_created: topic.cards_count,
    message: "",
  };
}

export function normalizeTopicKey(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
}

/** Keep the newest item per title (items should be newest-first). */
export function dedupeTopicsByTitle<T extends { id: string; title: string; created_at?: string }>(
  topics: T[]
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const topic of topics) {
    const key = normalizeTopicKey(topic.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(topic);
  }
  return out;
}

export function dedupeRecentLearnResults(
  items: LearnResult[],
  limit = 6
): LearnResult[] {
  const seen = new Set<string>();
  const out: LearnResult[] = [];
  for (const item of items) {
    const key = normalizeTopicKey(item.topic.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
