"use client";

import { useEffect, useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";

import { diffExplanationText } from "@/lib/diff-text";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const SUGGESTIONS = ["Simpler language", "Add one example", "Shorter"];

type RefineResponse = {
  reply: string;
  description: string;
  memory_hook: string | null;
};

type ExplanationRefineProps = {
  topicId: string;
  description: string;
  showPencil?: boolean;
  onUpdated: (description: string, memoryHook: string | null) => void;
  className?: string;
};

export function ExplanationRefine({
  topicId,
  description,
  showPencil = true,
  onUpdated,
  className,
}: ExplanationRefineProps) {
  const [open, setOpen] = useState(!showPencil);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [displayText, setDisplayText] = useState<React.ReactNode>(description);
  const [prevDescription, setPrevDescription] = useState(description);

  useEffect(() => {
    setDisplayText(description);
    setPrevDescription(description);
  }, [description]);

  async function submit(message: string) {
    const trimmed = message.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    try {
      const res = await apiFetch(`/api/topics/${topicId}/refine`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = (await res.json()) as RefineResponse;
      const oldDesc = prevDescription;
      setPrevDescription(data.description);
      setDisplayText(diffExplanationText(oldDesc, data.description));
      onUpdated(data.description, data.memory_hook);
      toast.success(data.reply);
      setOpen(false);
      setInput("");
    } catch (err) {
      toast.error("Could not update explanation", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-start gap-2">
        <p className="text-body flex-1 text-pretty leading-7 text-foreground">
          {displayText}
        </p>
        {showPencil && !open ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Refine explanation"
            onClick={() => setOpen(true)}
            className="shrink-0 text-muted-foreground"
          >
            <Pencil className="size-4" />
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Use simpler words, add a real-world example"
            disabled={loading}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submit(input);
              }
            }}
          />
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={loading}
                onClick={() => void submit(s)}
                className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="cta"
              disabled={!input.trim() || loading}
              onClick={() => void submit(input)}
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                "Apply"
              )}
            </Button>
            <Button
              type="button"
              size="sm"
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
      ) : null}
    </div>
  );
}
