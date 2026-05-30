export type ReviewItem = {
  card_id: string;
  topic_id: string;
  topic_title: string;
  card_type: string;
  prompt: string;
  reference: string;
  memory_hook: string | null;
};

export type ExplanationRead = {
  id: string;
  card_id: string;
  text: string;
  passed: boolean;
  score: number;
  gaps: string[];
  feedback: string;
  used_hint?: boolean;
  created_at: string;
};

export type ExplanationResponse = {
  explanation: ExplanationRead;
  reference: string;
  memory_hook: string | null;
  score_reason?: string | null;
  follow_up_question?: string | null;
  mastery_penalty?: number;
  schedule: {
    ease_factor: string;
    interval_days: number;
    next_review_at: string;
  };
};

export type PracticeHintResponse = {
  hint: string;
};

export type FollowUpCreate = {
  card_id: string;
  follow_up_question: string;
  original_answer: string;
  text: string;
};

export type FollowUpResponse = {
  feedback: string;
};

import type { Tag } from "@/lib/tag-types";

export type { Tag, TagWithCount } from "@/lib/tag-types";

export type LearnResultTopic = {
  id: string;
  title: string;
  description: string | null;
  cards_count: number;
  due_count: number;
  tags?: Tag[];
};

export type LearnResult = {
  topic: LearnResultTopic;
  cards_created: number;
  message: string;
};

export type Progress = {
  topics: number;
  cards: number;
  due_now: number;
  explanations_total: number;
  explanations_passed: number;
};

/** At least one non-whitespace character */
export const EXPLANATION_MIN_LENGTH = 1;
export const EXPLANATION_MAX_LENGTH = 2000;
