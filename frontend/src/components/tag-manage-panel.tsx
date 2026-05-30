"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { apiErrorMessage } from "@/lib/http-error";
import type { TagWithCount } from "@/lib/tag-types";

type TagManagePanelProps = {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
};

export function TagManagePanel({
  open,
  onClose,
  onChanged,
}: TagManagePanelProps) {
  const [tags, setTags] = useState<TagWithCount[]>([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/tags");
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, "Could not load tags"));
      }
      setTags((await res.json()) as TagWithCount[]);
    } catch (err) {
      toast.error("Could not load tags", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void load();
    }
  }, [open, load]);

  async function createTag() {
    const trimmed = newName.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const res = await apiFetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, "Could not create tag"));
      }
      setNewName("");
      toast.success("Tag created");
      await load();
      onChanged();
    } catch (err) {
      toast.error("Could not create tag", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setCreating(false);
    }
  }

  async function saveRename(tagId: string) {
    const trimmed = editName.trim();
    if (!trimmed) return;
    setSavingId(tagId);
    try {
      const res = await apiFetch(`/api/tags/${tagId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, "Could not rename tag"));
      }
      setEditingId(null);
      toast.success("Tag renamed");
      await load();
      onChanged();
    } catch (err) {
      toast.error("Could not rename tag", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setSavingId(null);
    }
  }

  async function removeTag(tagId: string) {
    setDeletingId(tagId);
    try {
      const res = await apiFetch(`/api/tags/${tagId}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error(await apiErrorMessage(res, "Could not delete tag"));
      }
      toast.success("Tag deleted");
      await load();
      onChanged();
    } catch (err) {
      toast.error("Could not delete tag", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setDeletingId(null);
    }
  }

  if (!open) {
    return null;
  }

  return (
    <div className="rounded-xl border border-border bg-card/50 p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium text-foreground">Manage tags</h3>
          <p className="text-xs text-muted-foreground">
            Rename or delete tags. Decks keep their other tags.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="mb-3 flex gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New tag name"
          disabled={creating}
          maxLength={40}
          className="flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void createTag();
            }
          }}
        />
        <Button
          type="button"
          variant="cta"
          disabled={!newName.trim() || creating}
          onClick={() => void createTag()}
        >
          {creating ? <Loader2 className="size-4 animate-spin" /> : "Add"}
        </Button>
      </div>

      <div className="max-h-56 overflow-y-auto rounded-lg border border-border/80">
        {loading ? (
          <p className="p-3 text-sm text-muted-foreground">Loading…</p>
        ) : tags.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">No tags yet.</p>
        ) : (
          <ul className="divide-y divide-border/80">
            {tags.map((tag) => (
              <li
                key={tag.id}
                className="flex items-center gap-2 px-3 py-2"
              >
                {editingId === tag.id ? (
                  <>
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 flex-1"
                      maxLength={40}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void saveRename(tag.id);
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="cta"
                      disabled={savingId === tag.id}
                      onClick={() => void saveRename(tag.id)}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {tag.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {tag.topic_count}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Rename ${tag.name}`}
                      onClick={() => {
                        setEditingId(tag.id);
                        setEditName(tag.name);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Delete ${tag.name}`}
                      disabled={deletingId !== null}
                      onClick={() => void removeTag(tag.id)}
                    >
                      {deletingId === tag.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
