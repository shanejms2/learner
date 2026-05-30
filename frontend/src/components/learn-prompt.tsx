"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ArrowUp, Loader2 } from "lucide-react";

import { LearnProgressPanel } from "@/components/learn-creating-card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type LearnPromptProps = {
  onSubmit: (input: string) => void | Promise<void>;
  loading?: boolean;
  blockWhileLoading?: boolean;
  progressLabel?: string;
  pendingItems?: { id: string; label: string }[];
  placeholder?: string;
  /** Cycle through placeholders when user has not typed */
  rotatingPlaceholders?: readonly string[];
  examples?: string[];
  className?: string;
  variant?: "default" | "hero";
  submitLabel?: string;
  onDraftChange?: (value: string) => void;
};

export function LearnPrompt({
  onSubmit,
  loading = false,
  blockWhileLoading = true,
  progressLabel,
  pendingItems = [],
  placeholder = "Type what you want to learn…",
  rotatingPlaceholders,
  examples = [],
  className,
  variant = "default",
  submitLabel = "Explore this",
  onDraftChange,
}: LearnPromptProps) {
  const [input, setInput] = useState("");
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  const placeholders =
    rotatingPlaceholders && rotatingPlaceholders.length > 0
      ? rotatingPlaceholders
      : null;

  useEffect(() => {
    if (!placeholders || input.trim()) return;
    const id = window.setInterval(() => {
      setPlaceholderIndex((i) => (i + 1) % placeholders.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [placeholders, input]);

  const activePlaceholder = placeholders
    ? placeholders[placeholderIndex]
    : placeholder;

  const progressPanels =
    pendingItems.length > 0
      ? pendingItems
      : loading && progressLabel
        ? [{ id: "__single", label: progressLabel }]
        : [];
  const showProgress = progressPanels.length > 0;
  const isBlocked = blockWhileLoading && loading;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBlocked) return;
    setInput("");
    onDraftChange?.("");
    void onSubmit(trimmed);
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div
        className={cn(
          "learn-capture-surface",
          showProgress && "border-primary/40 ring-1 ring-primary/20"
        )}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="relative">
          <Textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              onDraftChange?.(e.target.value);
            }}
            placeholder={activePlaceholder}
            rows={variant === "hero" ? 4 : 3}
            disabled={isBlocked}
            className={cn(
              "placeholder-breathe resize-none border-0 bg-transparent text-base shadow-none transition-colors focus-visible:ring-0",
              variant === "hero"
                ? "min-h-[7rem] px-5 pt-5 pb-16 text-lg focus-visible:bg-muted/15"
                : "min-h-[5.5rem] px-4 pt-4 pb-12 focus-visible:bg-muted/10"
            )}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
          />
          <div className="absolute right-3 bottom-3">
            {variant === "hero" ? (
              <Button
                type="submit"
                variant="cta"
                size="lg"
                disabled={!input.trim() || isBlocked}
                className="h-10 transition-transform active:scale-[0.98]"
              >
                {isBlocked ? (
                  <Loader2 data-icon="inline-start" className="animate-spin" />
                ) : (
                  <>
                    {submitLabel}
                    <ArrowRight data-icon="inline-end" />
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || isBlocked}
                className="rounded-full transition-transform active:scale-[0.98]"
                aria-label="Send"
              >
                {isBlocked ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <ArrowUp data-icon="inline-start" />
                )}
              </Button>
            )}
          </div>
        </form>
        {showProgress
          ? progressPanels.map((item) => (
              <LearnProgressPanel key={item.id} label={item.label} />
            ))
          : null}
      </div>
      {examples.length > 0 && !isBlocked ? (
        <div className="-mx-0.5 flex flex-wrap gap-2">
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setInput(example)}
              className="learn-chip"
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
