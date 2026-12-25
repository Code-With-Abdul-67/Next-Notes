"use client";

import { useState } from "react";
import { FolderOpen, MoreHorizontal, Pencil, RotateCcw } from "lucide-react";
import FolderFloat from "@/frontend/components/reactbits/FolderFloat/FolderFloat";
import FuseButton from "@/frontend/components/reactbits/FuseButton/FuseButton";
import HoldToDelete from "@/frontend/components/ui/HoldToDelete";
import { useThemeTokens } from "@/frontend/lib/useThemeTokens";
import type { FolderSummary } from "@/frontend/lib/views";

export interface FolderNote {
  id: string;
  title: string;
  updatedAt?: string;
}

interface FolderTileProps {
  folder: FolderSummary;
  /** Notes inside the folder — the tile shows the five most recent plus an overflow paper. */
  notes: FolderNote[];
  onOpen: () => void;
  onOpenNote: (id: string) => void;
  onRename: () => void;
  onArchive?: () => void;
  onDelete: () => void;
  onRestore?: () => void;
  archived?: boolean;
}

const MAX_PAPERS = 5;
const OPEN_VALUE = "__open__";

export default function FolderTile({
  folder, notes, onOpen, onOpenNote, onRename, onArchive, onDelete, onRestore, archived = false,
}: FolderTileProps) {
  const tokens = useThemeTokens();
  const [menuOpen, setMenuOpen] = useState(false);

  const sorted = [...notes].sort(
    (a, b) => new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime()
  );
  const visible = sorted.slice(0, MAX_PAPERS);
  const overflow = sorted.length - visible.length;

  const items = visible.map((n) => ({
    label: (n.title || "Untitled").slice(0, 28),
    value: n.id,
  }));
  if (overflow > 0) items.push({ label: `+${overflow} more`, value: OPEN_VALUE });

  const itemCount = folder.noteCount;

  return (
    <div className="flex flex-col w-[200px]">
      {/* The papers fly upward — keep this box tall enough that nothing is clipped. */}
      <div className="flex justify-start items-end pt-14 pb-1">
        <FolderFloat
          items={items}
          label={folder.name}
          sublabel={`${itemCount} ${itemCount === 1 ? "note" : "notes"}`}
          trigger="click"
          closeOnSelect
          drift={0}
          onSelect={(value) => (value === OPEN_VALUE ? onOpen() : onOpenNote(value))}
          folderColor={tokens.accent}
          frontColor={tokens.panelBg}
          paperColor={tokens.cardBg}
          itemColor={tokens.cardBg}
          itemTextColor={tokens.ink}
          labelColor={tokens.ink}
          width={200}
          height={148}
        />
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-1.5 text-xs font-medium text-white/45 hover:text-white transition-colors"
        >
          <FolderOpen size={13} />
          Open folder
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label={`Actions for ${folder.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white/30 hover:text-white hover:bg-white/5 transition-colors"
          >
            <MoreHorizontal size={15} />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div
                role="menu"
                className="absolute right-0 top-8 z-20 glass-panel border border-white/10 rounded-xl p-1 min-w-[180px] shadow-xl"
              >
                <button
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); onRename(); }}
                  className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <Pencil size={13} />
                  Rename
                </button>

                {archived
                  ? onRestore && (
                      <button
                        role="menuitem"
                        onClick={() => { setMenuOpen(false); onRestore(); }}
                        className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors"
                      >
                        <RotateCcw size={13} />
                        Restore
                      </button>
                    )
                  : onArchive && (
                      <div className="px-1 py-0.5">
                        <FuseButton
                          label="Archive"
                          undoLabel="Undo"
                          doneLabel="Archived"
                          size="sm"
                          radius={10}
                          fuse="bottom"
                          fuseThickness={1.5}
                          undoWindow={4000}
                          commitOn="press"
                          color={tokens.ink}
                          background={tokens.panelBg}
                          fuseColor={tokens.accent}
                          onCommit={() => onArchive()}
                          onUndo={() => onRestore?.()}
                        />
                      </div>
                    )}

                <div className="px-1 pt-1 pb-0.5">
                  <HoldToDelete
                    className="w-full"
                    label="Hold to delete folder"
                    doneLabel="Deleted"
                    onConfirm={() => { setMenuOpen(false); onDelete(); }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
