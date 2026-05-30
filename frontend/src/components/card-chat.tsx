"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";

type CardChatMessage = {
  role: "user" | "assistant";
  text: string;
};

type CardChatProps = {
  cardId: string;
  onUpdated: () => void;
  className?: string;
};

const suggestions = [
  "Make this simpler",
  "Add more examples",
  "Explain like I'm a beginner",
  "Add pronunciation tips",
];

export function CardChat({ cardId, onUpdated, className }: CardChatProps) {
  const [messages, setMessages] = useState<CardChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function send(message: string) {
    const trimmed = message.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);

    try {
      const res = await apiFetch(`/api/cards/${cardId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = (await res.json()) as { reply: string };
      setMessages((prev) => [...prev, { role: "assistant", text: data.reply }]);
      onUpdated();
    } catch (err) {
      toast.error("Could not update this", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={cn("flex flex-col gap-2 rounded-xl border border-border bg-muted/30 p-3", className)}>
      {messages.length > 0 ? (
        <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto text-sm">
          {messages.map((msg, i) => (
            <li
              key={`${msg.role}-${i}`}
              className={cn(
                "rounded-lg px-3 py-2",
                msg.role === "user"
                  ? "ml-6 bg-background text-foreground"
                  : "mr-6 bg-muted text-muted-foreground"
              )}
            >
              {msg.text}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => void send(s)}
            className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Learner to change this…"
          disabled={loading}
          className="h-9 flex-1"
        />
        <Button type="submit" size="icon" disabled={!input.trim() || loading} aria-label="Send">
          {loading ? <Loader2 className="animate-spin" /> : <Send data-icon="inline-start" />}
        </Button>
      </form>
    </div>
  );
}
