import Link from "next/link";

import { cn } from "@/lib/utils";

export function TagChip({
  name,
  href,
  active = false,
  onClick,
  className,
}: {
  name: string;
  href?: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const classes = cn(
    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
    active
      ? "border-primary/50 bg-primary/15 text-foreground"
      : "border-border/80 bg-muted/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground",
    className
  );

  if (href) {
    return (
      <Link href={href} className={classes} onClick={onClick}>
        {name}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick}>
        {name}
      </button>
    );
  }

  return <span className={classes}>{name}</span>;
}
