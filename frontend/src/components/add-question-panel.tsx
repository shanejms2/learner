"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { LearnProgressPanel } from "@/components/learn-creating-card";
import { apiFetch } from "@/lib/api";
import { redirectIfUnauthorized } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type LearnResponse = {
  cards_created: number;
  message: string;
};

const ADD_STEPS = [
  "Understanding what you want to add…",
  "Writing your practice question…",
] as const;

type AddQuestionPanelProps = {
  topicId: string;
  onAdded: () => void;
};

export function AddQuestionPanel({ topicId, onAdded }: AddQuestionPanelProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  async function submit() {
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    setProgressLabel(trimmed);
    setLoading(true);
    try {
      const res = await apiFetch(`/api/topics/${topicId}/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: trimmed }),
      });
      if (redirectIfUnauthorized(res)) {
        return;
      }
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = (await res.json()) as LearnResponse;
      toast.success(data.message);
      setInput("");
      setOpen(false);
      onAdded();
    } catch (err) {
      toast.error("Could not add question", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
      setProgressLabel(null);
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        onClick={() => setOpen(true)}
      >
        <Plus data-icon="inline-start" />
        Add a question
      </Button>
    );
  }

  return (
    <div
      className={cn(
        "learn-capture-surface overflow-hidden rounded-xl border border-dashed",
        loading && "border-primary/40 ring-1 ring-primary/20"
      )}
    >
      <div className="flex flex-col gap-2 p-4">
        <p className="text-sm text-muted-foreground">
          What else do you want to practice about this topic?
        </p>
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Ask about a related idea"
            disabled={loading}
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <Button
            type="button"
            variant="cta"
            disabled={!input.trim() || loading}
            onClick={() => void submit()}
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : "Add"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={loading}
            onClick={() => {
              setOpen(false);
              setInput("");
            }}
          >
            Cancel
          </Button>
        </div>
      </div>
      {loading && progressLabel ? (
        <LearnProgressPanel
          label={progressLabel}
          title="Adding to your deck"
          steps={ADD_STEPS}
          estimatedMs={14_000}
          durationHint="usually 10–15 seconds"
        />
      ) : null}
    </div>
  );
}
