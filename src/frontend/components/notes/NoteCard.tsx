"use client";

import { Pin, Trash2, RotateCcw, Lock, Unlock, Calendar, Copy, Download, Folder as FolderIcon } from "lucide-react";
import { motion } from "framer-motion";

export type NoteColor = "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink" | null;

interface Note {
  id: string;
  title: string;
  content: string;
  color?: NoteColor;
  tags?: string;
  isPinned: boolean;
  isLocked: boolean;
  isDeleted: boolean;
  updatedAt: string;
  createdAt?: string;
}

interface NoteCardProps {
  note: Note;
  onEdit: (note: Note) => void;
  onPinToggle?: (id: string, currentVal: boolean) => void;
  onLockToggle?: (id: string, currentVal: boolean) => void;
  onDeleteToggle?: (id: string, currentVal: boolean) => void;
  onDeletePermanent?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onExport?: (id: string, format: "md" | "txt") => void;
  folderName?: string;
  view: "all" | "vault" | "bin";
}

// Color accent map — border top + subtle background tint
const COLOR_STYLES: Record<NonNullable<NoteColor>, { border: string; glow: string; dot: string }> = {
  red:    { border: "border-t-red-500/60",    glow: "hover:shadow-red-500/10",    dot: "bg-red-400" },
  orange: { border: "border-t-orange-500/60", glow: "hover:shadow-orange-500/10", dot: "bg-orange-400" },
  yellow: { border: "border-t-yellow-400/60", glow: "hover:shadow-yellow-400/10", dot: "bg-yellow-400" },
  green:  { border: "border-t-green-500/60",  glow: "hover:shadow-green-500/10",  dot: "bg-green-400" },
  blue:   { border: "border-t-blue-500/60",   glow: "hover:shadow-blue-500/10",   dot: "bg-blue-400" },
  purple: { border: "border-t-purple-500/60", glow: "hover:shadow-purple-500/10", dot: "bg-purple-400" },
  pink:   { border: "border-t-pink-500/60",   glow: "hover:shadow-pink-500/10",   dot: "bg-pink-400" },
};

function IconBtn({
  label, onClick, className, children,
}: {
  label: string;
  onClick: () => void;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onTouchEnd={(e) => e.stopPropagation()}
      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors duration-150 ${className}`}
    >
      {children}
    </button>
  );
}

export default function NoteCard({
  note, onEdit, onPinToggle, onLockToggle, onDeleteToggle, onDeletePermanent, onDuplicate, onExport, folderName, view,
}: NoteCardProps) {
  const formattedDate = new Date(note.updatedAt).toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric",
  });
  const formattedTime = new Date(note.updatedAt).toLocaleTimeString(undefined, {
    hour: "2-digit", minute: "2-digit", hour12: true,
  });
  const fullTimestamp = `${formattedDate} • ${formattedTime}`;

  // Strip markdown syntax for plain-text preview
  const plainPreview = note.content
    ? note.content
        .replace(/#{1,6}\s/g, "")
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/\*(.+?)\*/g, "$1")
        .replace(/`(.+?)`/g, "$1")
        .replace(/\[(.+?)\]\(.+?\)/g, "$1")
        .replace(/^[-*+]\s/gm, "")
        .replace(/^\d+\.\s/gm, "")
        .trim()
    : "";

  const contentPreview = plainPreview || "No additional text";

  const wordCount = note.content.trim() ? note.content.trim().split(/\s+/).length : 0;

  const colorStyle = note.color ? COLOR_STYLES[note.color] : null;
  const noteTags = note.tags ? note.tags.split(",").filter(Boolean) : [];
  const isEncryptedPlaceholder = view === "bin" && note.isLocked;
  const displayTitle = isEncryptedPlaceholder
    ? "Encrypted vault note"
    : note.title || "Untitled Note";
  const displayPreview = isEncryptedPlaceholder
    ? "Encrypted content stays in the vault."
    : contentPreview;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.92, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.90, y: 15, transition: { duration: 0.2 } }}
      transition={{ type: "spring", stiffness: 300, damping: 25, layout: { duration: 0.25 } }}
    >
      <div
        onClick={() => view !== "bin" && onEdit(note)}
        className={`group relative overflow-hidden glass-card w-full h-[200px] flex flex-col rounded-xl border border-white/5 bg-[#141821] shadow-lg transition-all duration-300 cursor-pointer hover:bg-[#181c26] hover:border-white/15 ${
          colorStyle ? `border-t-2 ${colorStyle.border} ${colorStyle.glow}` : ""
        }`}
      >
        <div className="relative z-10 flex flex-col h-full w-full">
          {/* Header */}
          <div className="flex justify-between items-start gap-2 pt-4 px-4 pb-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {colorStyle && (
                <span className={`shrink-0 w-2 h-2 rounded-full ${colorStyle.dot}`} />
              )}
              <h4 className="font-bold text-white text-base line-clamp-1">
                {displayTitle}
              </h4>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {view === "all" && onPinToggle && (
                <IconBtn
                  label={note.isPinned ? "Unpin" : "Pin"}
                  onClick={() => onPinToggle(note.id, note.isPinned)}
                  className={note.isPinned ? "text-accent bg-accent-soft" : "text-white/20 hover:text-white hover:bg-white/5"}
                >
                  <Pin size={14} fill={note.isPinned ? "currentColor" : "none"} />
                </IconBtn>
              )}
              {view !== "bin" && onLockToggle && (
                <IconBtn
                  label={note.isLocked ? "Remove from Vault" : "Move to Vault"}
                  onClick={() => onLockToggle(note.id, note.isLocked)}
                  className={note.isLocked ? "text-amber-400 bg-amber-500/10" : "text-white/20 hover:text-amber-400 hover:bg-amber-500/10"}
                >
                  {note.isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                </IconBtn>
              )}
            </div>
          </div>

          {/* Tags */}
          {!isEncryptedPlaceholder && noteTags.length > 0 && (
            <div className="flex flex-wrap gap-1 px-4 pb-1" onClick={(e) => e.stopPropagation()}>
              {noteTags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="px-1.5 py-0.5 rounded-full bg-accent-soft border border-accent/15 text-[10px] text-accent/70 font-medium"
                >
                  #{tag}
                </span>
              ))}
              {noteTags.length > 3 && (
                <span className="text-[10px] text-white/30">+{noteTags.length - 3}</span>
              )}
            </div>
          )}

          {folderName && !isEncryptedPlaceholder && view !== "bin" && (
            <div className="flex items-center gap-1 px-4 pb-1 text-[10px] text-white/30">
              <FolderIcon size={10} />
              <span className="truncate">{folderName}</span>
            </div>
          )}

          {/* Body — plain text preview (stripped markdown) */}
          <p className="text-white/60 text-xs leading-relaxed overflow-hidden whitespace-pre-line px-4 py-1 flex-1 [display:-webkit-box] [-webkit-line-clamp:4] [-webkit-box-orient:vertical]">
            {displayPreview}
          </p>

          {/* Footer */}
          <div
            className="flex justify-between items-center bg-black/10 border-t border-white/5 py-2 px-4 mt-2"
            onClick={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5 text-[10px] text-white/40 transition-colors duration-300 group-hover:text-accent">
                <Calendar size={11} className="text-white/30 transition-colors duration-300 group-hover:text-accent" />
                <span>{fullTimestamp}</span>
              </div>
              {!note.isLocked && wordCount > 0 && (
                <span className="text-[10px] text-white/25">
                  {wordCount} {wordCount === 1 ? "word" : "words"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5">
              {view === "bin" ? (
                <>
                  {onDeleteToggle && (
                    <IconBtn
                      label="Recover note"
                      onClick={() => onDeleteToggle(note.id, note.isDeleted)}
                      className="text-white/30 hover:text-accent hover:bg-accent-soft"
                    >
                      <RotateCcw size={13} />
                    </IconBtn>
                  )}
                  {onDeletePermanent && (
                    <IconBtn
                      label="Delete permanently"
                      onClick={() => onDeletePermanent(note.id)}
                      className="text-white/30 hover:text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 size={13} />
                    </IconBtn>
                  )}
                </>
              ) : (
                <>
                  {onExport && !note.isLocked && (
                    <IconBtn
                      label="Export note"
                      onClick={() => onExport(note.id, "md")}
                      className="text-white/20 hover:text-green-400 hover:bg-green-500/10"
                    >
                      <Download size={13} />
                    </IconBtn>
                  )}
                  {onDuplicate && !note.isLocked && (
                    <IconBtn
                      label="Duplicate note"
                      onClick={() => onDuplicate(note.id)}
                      className="text-white/20 hover:text-blue-400 hover:bg-blue-500/10"
                    >
                      <Copy size={13} />
                    </IconBtn>
                  )}
                  {onDeleteToggle && (
                    <IconBtn
                      label="Move to recycle bin"
                      onClick={() => onDeleteToggle(note.id, note.isDeleted)}
                      className="text-white/20 hover:text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 size={13} />
                    </IconBtn>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
