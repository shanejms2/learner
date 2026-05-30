"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { TagChip } from "@/components/tag-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { apiErrorMessage } from "@/lib/http-error";
import type { Tag, TagWithCount } from "@/lib/tag-types";
import { MAX_TAGS_PER_DECK } from "@/lib/tag-types";

type TopicTagsEditorProps = {
  topicId: string;
  tags: Tag[];
  allTags: TagWithCount[];
  onUpdated: (tags: Tag[]) => void;
};

export function TopicTagsEditor({
  topicId,
  tags,
  allTags,
  onUpdated,
}: TopicTagsEditorProps) {
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [tagOptions, setTagOptions] = useState<TagWithCount[]>(allTags);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TagWithCount | null>(null);

  useEffect(() => {
    setTagOptions(allTags);
  }, [allTags]);

  const selectedIds = useMemo(() => new Set(tags.map((t) => t.id)), [tags]);
  const atMax = tags.length >= MAX_TAGS_PER_DECK;
  const available = tagOptions.filter((t) => !selectedIds.has(t.id));

  async function saveTagIds(tagIds: string[]) {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/topics/${topicId}/tags`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tag_ids: tagIds }),
      });
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, "Could not update tags"));
      }
      const topic = (await res.json()) as { tags: Tag[] };
      onUpdated(topic.tags ?? []);
      setPickerOpen(false);
      setNewTagName("");
    } catch (err) {
      toast.error("Could not update tags", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setSaving(false);
    }
  }

  function removeTag(tagId: string) {
    void saveTagIds(tags.filter((t) => t.id !== tagId).map((t) => t.id));
  }

  function addExistingTag(tagId: string) {
    if (atMax) return;
    void saveTagIds([...tags.map((t) => t.id), tagId]);
  }

  async function createAndAdd() {
    const trimmed = newTagName.trim();
    if (!trimmed || atMax) return;

    setSaving(true);
    try {
      const createRes = await apiFetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (!createRes.ok) {
        throw new Error(
          await apiErrorMessage(createRes, "Could not create tag")
        );
      }
      const created = (await createRes.json()) as Tag;
      setTagOptions((prev) => [
        ...prev,
        { ...created, topic_count: 0 },
      ]);
      await saveTagIds([...tags.map((t) => t.id), created.id]);
    } catch (err) {
      toast.error("Could not add tag", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
      setSaving(false);
    }
  }

  function requestDeleteTag(tag: TagWithCount) {
    setPendingDelete(tag);
    setDeleteOpen(true);
  }

  async function confirmDeleteTag() {
    if (!pendingDelete) return;
    setDeletingId(pendingDelete.id);
    try {
      const res = await apiFetch(`/api/tags/${pendingDelete.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, "Could not delete tag"));
      }
      toast.success("Tag deleted");
      setTagOptions((prev) => prev.filter((tag) => tag.id !== pendingDelete.id));
      setDeleteOpen(false);
      setPendingDelete(null);
    } catch (err) {
      toast.error("Could not delete tag", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-label">Tags</span>
        {saving ? (
          <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
        ) : null}
        <span className="text-xs text-muted-foreground">
          {tags.length}/{MAX_TAGS_PER_DECK}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {tags.map((tag) => (
          <span key={tag.id} className="inline-flex items-center gap-0.5">
            <TagChip name={tag.name} />
            <button
              type="button"
              className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`Remove ${tag.name}`}
              disabled={saving}
              onClick={() => removeTag(tag.id)}
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {!atMax ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            disabled={saving}
            onClick={() => setPickerOpen((o) => !o)}
          >
            <Plus className="size-3.5" />
            Add tag
          </Button>
        ) : null}
      </div>

      {pickerOpen && !atMax ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border/80 bg-muted/15 p-3">
          {available.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {available.map((tag) => (
                <div
                  key={tag.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border/80 bg-background px-2 py-1"
                >
                  <button
                    type="button"
                    disabled={saving || deletingId !== null}
                    className="min-w-0 flex-1 truncate text-left text-xs hover:text-foreground"
                    onClick={() => addExistingTag(tag.id)}
                  >
                    {tag.name}
                  </button>
                  <button
                    type="button"
                    disabled={saving || deletingId !== null}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                    aria-label={`Delete ${tag.name}`}
                    onClick={() => requestDeleteTag(tag)}
                  >
                    {deletingId === tag.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No other tags yet — create one below.
            </p>
          )}
          <div className="flex gap-2">
            <Input
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="New tag name"
              maxLength={40}
              disabled={saving}
              className="h-8 flex-1 text-sm"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void createAndAdd();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="cta"
              disabled={!newTagName.trim() || saving}
              onClick={() => void createAndAdd()}
            >
              Create
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setPendingDelete(null);
        }}
        title={`Delete tag “${pendingDelete?.name ?? ""}”?`}
        description="This will remove the tag from all decks. This action cannot be undone."
        loading={deletingId !== null}
        onConfirm={() => void confirmDeleteTag()}
      />
    </div>
  );
}
