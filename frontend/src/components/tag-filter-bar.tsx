"use client";

import { Settings2 } from "lucide-react";

import { TagChip } from "@/components/tag-chip";
import { Button } from "@/components/ui/button";
import type { TagWithCount } from "@/lib/tag-types";
import { cn } from "@/lib/utils";

export type TagFilter = "all" | "untagged" | { tagId: string };

type TagFilterBarProps = {
  tags: TagWithCount[];
  filter: TagFilter;
  onFilterChange: (filter: TagFilter) => void;
  onManageTags: () => void;
  className?: string;
};

export function TagFilterBar({
  tags,
  filter,
  onFilterChange,
  onManageTags,
  className,
}: TagFilterBarProps) {
  const allActive = filter === "all";
  const untaggedActive = filter === "untagged";
  const activeTagId =
    typeof filter === "object" && "tagId" in filter ? filter.tagId : null;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <TagChip
          name="All"
          active={allActive}
          onClick={() => onFilterChange("all")}
        />
        <TagChip
          name="Untagged"
          active={untaggedActive}
          onClick={() => onFilterChange("untagged")}
        />
        {tags.map((tag) => (
          <TagChip
            key={tag.id}
            name={
              tag.topic_count > 0
                ? `${tag.name} (${tag.topic_count})`
                : tag.name
            }
            active={activeTagId === tag.id}
            onClick={() => onFilterChange({ tagId: tag.id })}
          />
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs text-muted-foreground"
          onClick={onManageTags}
        >
          <Settings2 className="size-3.5" />
          Manage tags
        </Button>
      </div>
    </div>
  );
}
