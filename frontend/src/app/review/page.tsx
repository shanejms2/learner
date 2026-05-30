"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { VoiceActivityOverlay } from "@/components/voice-activity-overlay";
import { VoiceAnswerButton } from "@/components/voice-answer-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import { redirectIfUnauthorized } from "@/lib/auth";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useVoiceAnswer } from "@/hooks/use-voice-answer";
import { formatScheduleNote } from "@/lib/format";
import {
  EXPLANATION_MAX_LENGTH,
  type ExplanationResponse,
  type FollowUpResponse,
  type PracticeHintResponse,
  type Progress,
  type ReviewItem,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type Phase = "explain" | "result";
type View = "practice" | "session-complete" | "empty";

const THINKING_PLACEHOLDERS = [
  "Start with what you already understand…",
  "You don't need the perfect wording.",
  "Try explaining it casually.",
  "Even a rough explanation is useful.",
] as const;

const PHILOSOPHY_HINT = "Understanding matters more than perfect wording.";

export default function ReviewPage() {
  const { ready } = useRequireAuth();
  const [queue, setQueue] = useState<ReviewItem[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [includeAll, setIncludeAll] = useState(false);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("explain");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ExplanationResponse | null>(null);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionAnswered, setSessionAnswered] = useState(0);
  const [sessionPassed, setSessionPassed] = useState(0);
  const [sessionFailed, setSessionFailed] = useState(0);
  const [view, setView] = useState<View>("practice");
  const [contentVisible, setContentVisible] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showFollowUp, setShowFollowUp] = useState(true);
  const [followUpText, setFollowUpText] = useState("");
  const [followUpSubmitting, setFollowUpSubmitting] = useState(false);
  const [followUpFeedback, setFollowUpFeedback] = useState<string | null>(null);
  const [usedHint, setUsedHint] = useState(false);
  const [revealedAnswer, setRevealedAnswer] = useState(false);
  const [practiceHint, setPracticeHint] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintDialogOpen, setHintDialogOpen] = useState(false);

  function resetHint() {
    setUsedHint(false);
    setRevealedAnswer(false);
    setPracticeHint(null);
    setHintLoading(false);
    setHintDialogOpen(false);
  }

  function resetFollowUp() {
    setFollowUpText("");
    setFollowUpSubmitting(false);
    setFollowUpFeedback(null);
  }

  const appendVoiceText = useCallback((chunk: string) => {
    setText((prev) => {
      const merged = prev.trimEnd() ? `${prev.trimEnd()} ${chunk}` : chunk;
      return merged.slice(0, EXPLANATION_MAX_LENGTH);
    });
  }, []);

  const voice = useVoiceAnswer({
    onTranscript: appendVoiceText,
    onError: (message) => toast.error(message),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, pRes] = await Promise.all([
        apiFetch(
          `/api/review?limit=50${includeAll ? "&include_all=true" : ""}${
            topicId ? `&topic_id=${topicId}` : ""
          }`
        ),
        apiFetch("/api/progress"),
      ]);
      if (redirectIfUnauthorized(rRes) || redirectIfUnauthorized(pRes)) {
        return;
      }
      if (!rRes.ok) {
        throw new Error(await rRes.text());
      }
      if (!pRes.ok) {
        throw new Error(await pRes.text());
      }
      const items = (await rRes.json()) as ReviewItem[];
      setQueue(items);
      setSessionTotal(items.length);
      setIdx(0);
      setPhase("explain");
      setText("");
      setResult(null);
      setView(items.length === 0 ? "empty" : "practice");
      setProgress(await pRes.json());
    } catch (e) {
      toast.error("Could not load review queue", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, [includeAll, topicId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setTopicId(params.get("topic"));
    setIncludeAll(params.get("all") === "1");
  }, []);

  useEffect(() => {
    if (ready) {
      void load();
    }
  }, [load, ready]);

  useEffect(() => {
    if (result) {
      setGuideOpen(!result.explanation.passed);
    }
  }, [result]);

  function transitionPhase(next: Phase, after?: () => void) {
    setContentVisible(false);
    window.setTimeout(() => {
      setPhase(next);
      after?.();
      setContentVisible(true);
    }, 150);
  }

  const current = queue[idx];
  const cardsSeen = sessionTotal - queue.length;
  const progressPct =
    sessionTotal > 0 ? Math.round((cardsSeen / sessionTotal) * 100) : 0;
  const placeholder =
    THINKING_PLACEHOLDERS[cardsSeen % THINKING_PLACEHOLDERS.length];

  const {
    supported: voiceSupported,
    listening: voiceListening,
    transcribing: voiceTranscribing,
    toggle: voiceToggle,
    stop: stopVoice,
  } = voice;

  const [voiceShortcutHint, setVoiceShortcutHint] = useState("Ctrl+Shift+V");

  useEffect(() => {
    const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
    setVoiceShortcutHint(isMac ? "⌘⇧V" : "Ctrl+Shift+V");
  }, []);

  useEffect(() => {
    if (phase !== "explain" || !voiceSupported) {
      return;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "v" || !e.shiftKey) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey) {
        return;
      }
      if (submitting || voiceTranscribing) {
        return;
      }
      e.preventDefault();
      voiceToggle();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, voiceSupported, voiceTranscribing, voiceToggle, submitting]);

  useEffect(() => {
    if (phase !== "explain") {
      stopVoice();
    }
  }, [phase, stopVoice]);

  async function submitExplanation(e: React.FormEvent) {
    e.preventDefault();
    if (!current) return;
    stopVoice();
    const trimmed = text.trim();
    if (!trimmed) {
      toast.error("Write a few words first");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/explanations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card_id: current.card_id,
          text: trimmed,
          used_hint: usedHint,
        }),
      });
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = (await res.json()) as ExplanationResponse;
      setResult(data);
      resetFollowUp();
      setShowFollowUp(Boolean(data.follow_up_question));
      setSessionAnswered((n) => n + 1);
      if (data.explanation.passed) {
        setSessionPassed((n) => n + 1);
        toast.success("Nice work — you’ve got the core idea");
      } else {
        setSessionFailed((n) => n + 1);
        toast.message("Good effort — see what to deepen");
      }
      transitionPhase("result");
      const pRes = await apiFetch("/api/progress");
      if (pRes.ok) {
        setProgress(await pRes.json());
      }
    } catch (err) {
      toast.error("Could not check your answer", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  function advanceQueue({ skipped = false }: { skipped?: boolean } = {}) {
    stopVoice();
    const next = queue.filter((_, i) => i !== idx);
    setQueue(next);
    setIdx(0);
    setText("");
    setResult(null);
    resetFollowUp();
    resetHint();
    setShowFollowUp(true);
    if (next.length === 0 && sessionAnswered > 0) {
      setView("session-complete");
    } else if (next.length === 0) {
      setView("empty");
    } else {
      if (skipped) {
        setContentVisible(true);
        setPhase("explain");
      } else {
        transitionPhase("explain");
      }
    }
  }

  function nextCard() {
    advanceQueue();
  }

  function skipCard() {
    if (!current || submitting || voiceTranscribing) return;
    toast.message("Skipped — stays in your queue");
    advanceQueue({ skipped: true });
  }

  useEffect(() => {
    if (phase !== "explain" || view !== "practice") {
      return;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") {
        return;
      }
      if (submitting || voiceTranscribing || !current) {
        return;
      }
      e.preventDefault();
      toast.message("Skipped — stays in your queue");
      advanceQueue({ skipped: true });
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, view, submitting, voiceTranscribing, current]);

  function tryAgain() {
    stopVoice();
    resetFollowUp();
    resetHint();
    transitionPhase("explain", () => {
      setText("");
      setResult(null);
      setShowFollowUp(true);
    });
  }

  async function revealHint() {
    if (!current || usedHint || hintLoading) return;
    setHintDialogOpen(false);
    setHintLoading(true);
    try {
      const res = await apiFetch("/api/explanations/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ card_id: current.card_id }),
      });
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = (await res.json()) as PracticeHintResponse;
      setPracticeHint(data.hint);
      setUsedHint(true);
      toast.message("Clue revealed — mastery gain will be reduced when you submit");
    } catch (err) {
      toast.error("Could not get a clue", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setHintLoading(false);
    }
  }

  async function submitFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!current || !result?.follow_up_question) return;
    const trimmed = followUpText.trim();
    if (!trimmed) {
      toast.error("Write a few words first");
      return;
    }
    setFollowUpSubmitting(true);
    try {
      const res = await apiFetch("/api/explanations/follow-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card_id: current.card_id,
          follow_up_question: result.follow_up_question,
          original_answer: result.explanation.text,
          text: trimmed,
        }),
      });
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = (await res.json()) as FollowUpResponse;
      setFollowUpFeedback(data.feedback);
    } catch (err) {
      toast.error("Could not reflect on your answer", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setFollowUpSubmitting(false);
    }
  }

  function handleTextChange(value: string) {
    setText(value);
  }

  if (!ready) {
    return (
      <AppShell compact hideTitle title="Practice">
        <div className="text-sm text-muted-foreground">Loading…</div>
      </AppShell>
    );
  }

  return (
    <AppShell compact hideTitle title="Practice">
      {sessionTotal > 0 && view === "practice" ? (
        <div className="mx-auto h-px w-full max-w-2xl overflow-hidden rounded-full bg-border/60">
          <div
            className="h-full bg-progress/80 transition-all duration-500 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-64" />
      ) : view === "session-complete" ? (
        <Card>
          <CardHeader>
            <CardTitle>Session complete</CardTitle>
            <CardDescription>You finished this practice round.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <p>
              <span className="text-muted-foreground">Practiced: </span>
              <span className="font-medium">{sessionAnswered} concepts</span>
            </p>
            <p>
              <span className="text-muted-foreground">Passed: </span>
              <span className="font-medium text-pass">{sessionPassed}</span>
            </p>
            <p>
              <span className="text-muted-foreground">To revisit: </span>
              <span className="font-medium text-warn">{sessionFailed}</span>
            </p>
            {progress ? (
              <p className="mt-2 text-muted-foreground">
                Next session: soon · {progress.due_now} due
              </p>
            ) : null}
          </CardContent>
          <CardFooter className="flex-wrap gap-2">
            <Link href="/topics">
              <Button variant="cta">Back to your list</Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSessionAnswered(0);
                setSessionPassed(0);
                setSessionFailed(0);
                setView("practice");
                setIncludeAll(true);
              }}
            >
              Practice again
            </Button>
          </CardFooter>
        </Card>
      ) : view === "empty" || queue.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>All caught up</CardTitle>
            <CardDescription>
              Nothing is ready right now. You can still practice anyway, or add
              something new.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex-wrap gap-2">
            {!includeAll && (progress?.cards ?? 0) > 0 ? (
              <Button type="button" variant="cta" onClick={() => setIncludeAll(true)}>
                Practice anyway
              </Button>
            ) : null}
            <Link href="/topics">
              <Button variant="outline">
                Open your list
                <ArrowRight data-icon="inline-end" />
              </Button>
            </Link>
          </CardFooter>
        </Card>
      ) : current && phase === "explain" ? (
        <div
          className={cn(
            "phase-fade mx-auto flex w-full max-w-2xl flex-col gap-8 sm:gap-9",
            !contentVisible && "phase-fade-out"
          )}
        >
          <div className="flex flex-col gap-5">
            <div className="flex items-baseline justify-between gap-4 text-xs text-muted-foreground/75">
              <span className="truncate">{current.topic_title}</span>
              <span className="shrink-0 tabular-nums">
                {cardsSeen + 1} / {sessionTotal}
              </span>
            </div>
            <h2 className="practice-question text-pretty">{current.prompt}</h2>
          </div>

          <form
            id="explanation-form"
            onSubmit={(e) => void submitExplanation(e)}
            className="flex flex-col gap-3"
          >
            <p className="text-xs leading-relaxed text-muted-foreground/60">
              {PHILOSOPHY_HINT}
            </p>
            {practiceHint ? (
              <div className="rounded-xl border border-warn/25 bg-warn/5 px-4 py-3">
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-warn/90">
                  <Lightbulb className="size-3.5" />
                  Clue
                </p>
                <p className="text-sm leading-relaxed text-foreground/90">
                  {practiceHint}
                </p>
                {current.memory_hook ? (
                  <p className="mt-2 text-sm italic leading-relaxed text-muted-foreground">
                    Memory cue: {current.memory_hook}
                  </p>
                ) : null}
                <p className="mt-2 text-[11px] text-muted-foreground/60">
                  Submitting with this clue lowers mastery (−2) and reviews this
                  sooner.
                </p>
              </div>
            ) : null}
            {revealedAnswer ? (
              <div className="rounded-xl border border-warn/25 bg-warn/5 px-4 py-3">
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-warn/90">
                  Answer guide (revealed)
                </p>
                <p className="text-sm leading-relaxed text-foreground/90">
                  {current.reference}
                </p>
                {current.memory_hook ? (
                  <p className="mt-2 text-sm italic leading-relaxed text-muted-foreground">
                    Memory cue: {current.memory_hook}
                  </p>
                ) : null}
                <p className="mt-2 text-[11px] text-muted-foreground/60">
                  Since the answer was revealed, submission lowers mastery (−2)
                  and reviews this sooner.
                </p>
              </div>
            ) : null}
            <div
              className={cn(
                "thinking-surface",
                (voiceListening || voiceTranscribing) &&
                  "thinking-surface--voice-active"
              )}
            >
              {(voiceListening || voiceTranscribing) && (
                <VoiceActivityOverlay
                  mode={voiceListening ? "listening" : "transcribing"}
                  shortcutHint={voiceListening ? voiceShortcutHint : undefined}
                />
              )}
              <Textarea
                id="explanation"
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                onFocus={() => {
                  if (voiceListening) stopVoice();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (
                      !submitting &&
                      !voiceTranscribing &&
                      text.trim().length > 0
                    ) {
                      e.currentTarget.form?.requestSubmit();
                    }
                  }
                }}
                placeholder={placeholder}
                rows={6}
                maxLength={EXPLANATION_MAX_LENGTH}
                disabled={submitting}
                className="min-h-[9rem] resize-none border-0 bg-transparent px-4 pb-12 pt-4 text-[0.9375rem] leading-[1.75] shadow-none placeholder:text-muted-foreground/45 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent"
              />
              <div className="flex items-center justify-between gap-2 px-4 pb-3">
                {voiceSupported ? (
                  <div className="flex min-w-0 items-center gap-2">
                    <VoiceAnswerButton
                      listening={voiceListening}
                      transcribing={voiceTranscribing}
                      disabled={submitting}
                      onToggle={voiceToggle}
                    />
                    {!voiceListening && !voiceTranscribing ? (
                      <span className="truncate text-xs text-muted-foreground/50">
                        {voiceShortcutHint}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <span />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-muted-foreground/70 hover:text-muted-foreground"
                  disabled={submitting || voiceTranscribing}
                  onClick={skipCard}
                  title="Skip (Esc)"
                >
                  Skip
                <kbd className="hidden rounded border border-border/60 bg-muted/40 px-1 py-0.5 font-sans text-[10px] font-medium text-muted-foreground/55 sm:inline">
                  Esc
                </kbd>
                </Button>
                {!usedHint ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 border-border/60 text-muted-foreground hover:text-foreground"
                    disabled={submitting || voiceTranscribing || hintLoading}
                    onClick={() => setHintDialogOpen(true)}
                  >
                    {hintLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Lightbulb className="size-3.5" />
                    )}
                    Need a clue?
                  </Button>
                ) : null}
                {!revealedAnswer ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 border-border/60 text-muted-foreground hover:text-foreground"
                    disabled={submitting || voiceTranscribing}
                    onClick={() => {
                      setRevealedAnswer(true);
                      setUsedHint(true);
                    }}
                  >
                    Reveal answer
                  </Button>
                ) : null}
              </div>
              <Button
                type="submit"
                variant="cta"
                disabled={
                  submitting || voiceTranscribing || !text.trim()
                }
              >
                {submitting ? (
                  <>
                    <Loader2 data-icon="inline-start" className="animate-spin" />
                    Reflecting…
                  </>
                ) : (
                  <>
                    Done explaining
                    <ArrowRight data-icon="inline-end" />
                  </>
                )}
              </Button>
            </div>

            <AlertDialog open={hintDialogOpen} onOpenChange={setHintDialogOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Use a clue?</AlertDialogTitle>
                  <AlertDialogDescription className="text-pretty leading-relaxed">
                    You&apos;ll get a small nudge toward the idea — not the full
                    answer. When you submit, mastery drops by 2 points and this
                    card comes back sooner for review.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep thinking</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void revealHint()}>
                    Show clue
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </form>
        </div>
      ) : current && phase === "result" && result ? (
        <div
          className={cn(
            "phase-fade mx-auto flex w-full max-w-2xl flex-col gap-7 sm:gap-8",
            !contentVisible && "phase-fade-out"
          )}
        >
          <div className="flex flex-col gap-5">
            <div className="flex items-baseline justify-between gap-4 text-xs text-muted-foreground/75">
              <span className="truncate">{current.topic_title}</span>
              <span className="shrink-0 tabular-nums">
                {cardsSeen} / {sessionTotal}
              </span>
            </div>
            <h2 className="practice-question text-pretty">{current.prompt}</h2>
          </div>

          <div className="rounded-2xl border border-border/45 bg-muted/15 px-4 py-3.5">
            <p className="mb-2 text-[11px] font-medium tracking-wide text-muted-foreground/60 uppercase">
              Your explanation
            </p>
            <p className="whitespace-pre-wrap text-[0.9375rem] leading-[1.75] text-foreground/90">
              {result.explanation.text}
            </p>
          </div>

          <p className="text-[1.0625rem] leading-relaxed text-foreground/90 sm:text-lg">
            {result.explanation.feedback}
          </p>

          <div
            className={cn(
              "border-l-4 py-1 pl-3",
              result.explanation.passed ? "border-pass" : "border-warn"
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  "text-xs",
                  result.explanation.passed
                    ? "border-pass/40 text-pass"
                    : "border-warn/40 text-warn"
                )}
              >
                {result.explanation.passed ? "Nice work" : "Keep building"}
              </Badge>
              <span className="text-xs text-muted-foreground/70">
                Mastery {result.explanation.score}/10
                {(result.mastery_penalty ?? 0) > 0 ||
                result.explanation.used_hint ? (
                  <span className="text-warn">
                    {" "}
                    · clue used (−{result.mastery_penalty ?? 2})
                  </span>
                ) : null}
              </span>
            </div>
            {result.score_reason ? (
              <p className="mt-2 text-sm text-muted-foreground/85">
                Why this score: {result.score_reason}
              </p>
            ) : null}
          </div>

          {result.explanation.gaps.length > 0 &&
          !result.explanation.passed ? (
            <div className="rounded-xl bg-muted/30 p-4">
              <p className="text-label mb-2">Ways to deepen</p>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
                {result.explanation.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.follow_up_question && showFollowUp ? (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <p className="text-label mb-1">Optional — deepen a bit</p>
              <p className="mb-3 text-xs leading-relaxed text-muted-foreground/65">
                A quick reflection on how you&apos;d use this idea. Doesn&apos;t
                change your review schedule.
              </p>
              <p className="mb-4 text-sm leading-relaxed text-foreground">
                {result.follow_up_question}
              </p>
              {followUpFeedback ? (
                <p className="border-t border-border/40 pt-3 text-sm leading-relaxed text-foreground/90">
                  {followUpFeedback}
                </p>
              ) : (
                <form
                  onSubmit={(e) => void submitFollowUp(e)}
                  className="flex flex-col gap-3"
                >
                  <div className="thinking-surface">
                    <Textarea
                      value={followUpText}
                      onChange={(e) => setFollowUpText(e.target.value)}
                      placeholder="Think it through in your own words…"
                      rows={3}
                      maxLength={EXPLANATION_MAX_LENGTH}
                      disabled={followUpSubmitting}
                      className="min-h-[5.5rem] resize-none border-0 bg-transparent px-3 py-3 text-[0.9375rem] leading-[1.7] shadow-none placeholder:text-muted-foreground/45 focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground/70 hover:text-muted-foreground"
                      disabled={followUpSubmitting}
                      onClick={() => setShowFollowUp(false)}
                    >
                      Skip for now
                    </Button>
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={followUpSubmitting || !followUpText.trim()}
                    >
                      {followUpSubmitting ? (
                        <>
                          <Loader2
                            data-icon="inline-start"
                            className="animate-spin"
                          />
                          Reflecting…
                        </>
                      ) : (
                        "Share thinking"
                      )}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : null}

          <div className="rounded-xl border border-border">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
              onClick={() => setGuideOpen((o) => !o)}
            >
              Answer guide
              {guideOpen ? (
                <ChevronUp className="size-4 shrink-0" />
              ) : (
                <ChevronDown className="size-4 shrink-0" />
              )}
            </button>
            {guideOpen ? (
              <div className="border-t border-border px-4 pb-4 text-sm leading-6 text-muted-foreground">
                {result.reference}
              </div>
            ) : null}
          </div>

          <Link
            href={`/topics/${current.topic_id}`}
            className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
          >
            ← Re-read the explanation for {current.topic_title}
          </Link>

          <div className="flex flex-wrap gap-2">
            {!result.explanation.passed ? (
              <Button type="button" variant="cta" size="lg" onClick={tryAgain}>
                Try again
              </Button>
            ) : null}
            <Button
              type="button"
              variant={result.explanation.passed ? "cta" : "ghost"}
              size="lg"
              onClick={nextCard}
            >
              Next question
              <ArrowRight data-icon="inline-end" />
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            {formatScheduleNote(
              result.explanation.passed,
              result.schedule.next_review_at,
              result.schedule.interval_days
            )}
          </p>
        </div>
      ) : null}
    </AppShell>
  );
}
