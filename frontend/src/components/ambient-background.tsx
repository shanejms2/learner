"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const FLOATING_CONCEPTS = [
  "explain",
  "understand",
  "remember",
  "clarity",
  "teach",
  "connect",
];

type AmbientBackgroundProps = {
  className?: string;
  interactive?: boolean;
};

export function AmbientBackground({
  className,
  interactive = true,
}: AmbientBackgroundProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 50, y: 40 });

  useEffect(() => {
    if (!interactive) return;

    function onMove(e: MouseEvent) {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setSpot({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
      });
    }

    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, [interactive]);

  return (
    <div
      ref={rootRef}
      className={cn(
        "ambient-root pointer-events-none fixed inset-0 -z-10 overflow-hidden",
        className
      )}
      aria-hidden
    >
      <div className="ambient-noise absolute inset-0" />
      <div
        className="ambient-glow-primary absolute inset-0 transition-[background] duration-700 ease-out"
        style={
          interactive
            ? {
                background: `radial-gradient(ellipse 55% 45% at ${spot.x}% ${spot.y}%, oklch(0.55 0.06 155 / 12%), transparent 70%)`,
              }
            : undefined
        }
      />
      <div className="ambient-glow-secondary absolute inset-0" />
      <div className="ambient-vignette absolute inset-0" />
      <div className="absolute inset-0">
        {FLOATING_CONCEPTS.map((word, i) => (
          <span
            key={word}
            className="ambient-float-word absolute font-heading text-[0.65rem] font-medium tracking-[0.2em] text-foreground/[0.04] uppercase select-none sm:text-xs"
            style={{
              left: `${12 + (i * 14) % 72}%`,
              top: `${8 + (i * 17) % 78}%`,
              animationDelay: `${i * 1.8}s`,
            }}
          >
            {word}
          </span>
        ))}
      </div>
    </div>
  );
}
