import type { ReactNode } from "react";

/** Word-level diff for inline explanation highlight animation. */
export function diffExplanationText(
  previous: string,
  next: string
): ReactNode {
  const prevWords = previous.split(/(\s+)/);
  const nextWords = next.split(/(\s+)/);
  const prevSet = new Set(prevWords.filter((w) => w.trim()));

  return nextWords.map((word, i) => {
    const isWhitespace = !word.trim();
    if (isWhitespace) {
      return <span key={i}>{word}</span>;
    }
    const changed = !prevSet.has(word);
    if (changed) {
      return (
        <mark key={i} className="explanation-highlight bg-transparent">
          {word}
        </mark>
      );
    }
    return <span key={i}>{word}</span>;
  });
}
