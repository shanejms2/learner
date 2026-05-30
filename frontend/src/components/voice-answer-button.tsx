"use client";

import { Loader2, Mic, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type VoiceAnswerButtonProps = {
  listening: boolean;
  transcribing?: boolean;
  disabled?: boolean;
  onToggle: () => void;
  className?: string;
};

export function VoiceAnswerButton({
  listening,
  transcribing = false,
  disabled = false,
  onToggle,
  className,
}: VoiceAnswerButtonProps) {
  const busy = disabled || transcribing;

  return (
    <span className="relative inline-flex shrink-0">
      {listening ? (
        <span
          className="voice-mic-pulse pointer-events-none absolute inset-0 rounded-full bg-destructive/40"
          aria-hidden
        />
      ) : null}
    <Button
      type="button"
      variant={listening ? "default" : "outline"}
      size="icon"
      disabled={busy}
      onClick={onToggle}
      aria-pressed={listening}
      aria-label={
        transcribing
          ? "Transcribing"
          : listening
            ? "Stop recording"
            : "Answer with your voice"
      }
      title={
        transcribing
          ? "Transcribing…"
          : listening
            ? "Stop and transcribe"
            : "Answer with your voice"
      }
      className={cn(
        "size-10 shrink-0 rounded-full transition-colors",
        listening && "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        transcribing && "border-primary/30 bg-muted/40",
        className
      )}
    >
      {transcribing || disabled ? (
        <Loader2 className="size-4 animate-spin" />
      ) : listening ? (
        <Square className="size-4 fill-current" />
      ) : (
        <Mic className="size-4" />
      )}
    </Button>
    </span>
  );
}
