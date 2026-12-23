"use client";

import { useState } from "react";
import { Folder as FolderIcon, Plus, Trash2, X } from "lucide-react";
import type { FolderOption } from "@/frontend/lib/vault/folder";

interface FolderSidebarProps {
  folders: FolderOption[];
  activeFolderId: string | null;
  onSelect: (id: string | null) => void;
  onCreate: (name: string) => Promise<void>;
  onDelete: (id: string) => void;
}

export default function FolderSidebar({
  folders,
  activeFolderId,
  onSelect,
  onCreate,
  onDelete,
}: FolderSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onCreate(trimmed);
      setName("");
      setCreating(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass-panel rounded-xl border border-white/5 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-white/35">
          <FolderIcon size={13} />
          Folders
        </div>
        <button
          type="button"
          onClick={() => setCreating((value) => !value)}
          aria-label={creating ? "Cancel new folder" : "New folder"}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-white/35 hover:text-white hover:bg-white/5 transition-colors"
        >
          {creating ? <X size={14} /> : <Plus size={14} />}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={`px-2.5 h-7 rounded-lg text-xs font-medium border transition-colors ${
            activeFolderId === null
              ? "text-accent bg-accent-soft border-accent/30"
              : "text-white/45 border-white/8 hover:text-white hover:bg-white/5"
          }`}
        >
          All notes
        </button>
        <button
          type="button"
          onClick={() => onSelect("scattered")}
          className={`px-2.5 h-7 rounded-lg text-xs font-medium border transition-colors ${
            activeFolderId === "scattered"
              ? "text-accent bg-accent-soft border-accent/30"
              : "text-white/45 border-white/8 hover:text-white hover:bg-white/5"
          }`}
        >
          Scattered
        </button>
        {folders.map((folder) => (
          <div
            key={folder.id}
            className={`group flex items-center gap-1 rounded-lg border transition-colors ${
              activeFolderId === folder.id
                ? "text-accent bg-accent-soft border-accent/30"
                : "text-white/45 border-white/8 hover:text-white hover:bg-white/5"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(folder.id)}
              className="flex items-center gap-1.5 px-2.5 h-7 text-xs font-medium"
            >
              {folder.color && (
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: folder.color }}
                />
              )}
              <FolderIcon size={12} />
              <span className="max-w-[140px] truncate">{folder.name}</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(folder.id)}
              aria-label={`Delete folder ${folder.name}`}
              className="w-6 h-7 flex items-center justify-center text-white/20 hover:text-red-400 transition-colors"
            >
              <Trash2 size={11} />
            </button>
          </div>
        ))}
      </div>

      {creating && (
        <form onSubmit={submit} className="mt-2 flex items-center gap-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Folder name"
            maxLength={100}
            autoFocus
            className="flex-1 min-w-0 h-8 rounded-lg bg-white/[0.04] border border-white/10 px-2.5 text-xs text-white/80 placeholder:text-white/25 outline-none focus:border-accent/40"
          />
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="h-8 px-3 rounded-lg text-xs font-semibold text-white bg-primary disabled:opacity-40"
          >
            {saving ? "Adding..." : "Add"}
          </button>
        </form>
      )}
    </div>
  );
}
