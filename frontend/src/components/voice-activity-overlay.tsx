"use client";

import { cn } from "@/lib/utils";

type VoiceActivityOverlayProps = {
  mode: "listening" | "transcribing";
  shortcutHint?: string;
  className?: string;
};

export function VoiceActivityOverlay({
  mode,
  shortcutHint,
  className,
}: VoiceActivityOverlayProps) {
  const isListening = mode === "listening";

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl px-6 py-8",
        isListening
          ? "voice-overlay-listening"
          : "voice-overlay-transcribing",
        className
      )}
    >
      <div className="voice-overlay-backdrop absolute inset-0 rounded-2xl" />

      <div className="relative flex flex-col items-center gap-4">
        {isListening ? (
          <div
            className="voice-wave-bars flex h-10 items-end justify-center gap-1.5"
            aria-hidden
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="voice-wave-bar w-1 rounded-full bg-primary/80"
                style={{ animationDelay: `${i * 0.12}s` }}
              />
            ))}
          </div>
        ) : (
          <div className="voice-transcribe-ring relative size-12" aria-hidden>
            <span className="voice-transcribe-orbit absolute inset-0 rounded-full border-2 border-primary/20" />
            <span className="voice-transcribe-orbit voice-transcribe-orbit--delayed absolute inset-1 rounded-full border-2 border-primary/35" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="voice-transcribe-dot size-2 rounded-full bg-primary/70" />
            </span>
          </div>
        )}

        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-sm font-medium text-foreground/90">
            {isListening ? "Listening" : "Transcribing"}
          </p>
          <p className="max-w-[16rem] text-xs leading-relaxed text-muted-foreground/80">
            {isListening
              ? "Speak your explanation — stop when you're done."
              : "Turning your speech into text…"}
          </p>
          {isListening && shortcutHint ? (
            <p className="mt-1 text-[11px] text-muted-foreground/55">
              Press {shortcutHint} to stop
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
