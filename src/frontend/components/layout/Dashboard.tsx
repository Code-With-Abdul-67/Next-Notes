"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession, signOut } from "next-auth/react";
import { useIsMac } from "@/frontend/lib/useIsMac";

import { Input } from "@nextui-org/react";
import CustomSpinner from "@/frontend/components/ui/CustomSpinner";
import { Search, FileText, Trash2, Lock, Trash, Plus, LockKeyhole, KeyRound, ArrowUpDown, Tag, X, CheckSquare, Bot, Archive, FolderPlus, MoreHorizontal, Pencil, Folder } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import Sidebar from "@/frontend/components/layout/Sidebar";
import NoteCard from "@/frontend/components/notes/NoteCard";
import type { NoteColor } from "@/frontend/components/notes/NoteCard";
import NoteEditorModal from "@/frontend/components/notes/NoteEditorModal";
import BinDeleteModal from "@/frontend/components/notes/BinDeleteModal";
import VaultLock from "@/frontend/components/vault/VaultLock";
import VaultUnlockModal from "@/frontend/components/vault/VaultUnlockModal";
import InstallPrompt from "@/frontend/components/layout/InstallPrompt";
import ConfirmationModal from "@/frontend/components/ui/ConfirmationModal";
import HoldToDelete from "@/frontend/components/ui/HoldToDelete";
import { useToast } from "@/frontend/components/ui/ToastProvider";
import SessionGuard from "@/frontend/components/layout/SessionGuard";
import ShortcutsModal from "@/frontend/components/ui/ShortcutsModal";
import CommandPalette from "@/frontend/components/ui/CommandPalette";

import SettingsModal from "@/frontend/components/ui/SettingsModal";
import DeleteAccountModal from "@/frontend/components/ui/DeleteAccountModal";
import TodoList from "@/frontend/components/todos/TodoList";
import NoraSection from "@/frontend/components/nora/NoraSection";
import { useVault } from "@/frontend/lib/vault/useVault";
import { decryptNoteV2, encryptNoteV2 } from "@/frontend/lib/vault/note";
import { decryptFolderName, encryptFolderName } from "@/frontend/lib/vault/folder";
import RecoveryKeyModal from "@/frontend/components/vault/RecoveryKeyModal";
import ChangeVaultPasswordModal from "@/frontend/components/vault/ChangeVaultPasswordModal";
import VaultDeleteModal from "@/frontend/components/vault/VaultDeleteModal";
import FolderTile from "@/frontend/components/folders/FolderTile";
import FolderDialog from "@/frontend/components/folders/FolderDialog";
import type { FolderSummary, View } from "@/frontend/lib/views";

type DashboardFolder = FolderSummary & { encryptedName?: string | null };

type SortOption = "updated" | "created" | "title";

interface Note {
  id: string;
  title: string;
  content: string;
  color?: NoteColor;
  tags?: string;
  encryptedData?: string | null;
  isPinned: boolean;
  isLocked: boolean;
  isDeleted: boolean;
  isArchived?: boolean;
  folderId?: string | null;
  updatedAt: string;
  createdAt?: string;
}

interface FolderRecord {
  id: string;
  name: string;
  encryptedName?: string | null;
  color?: string | null;
  isArchived?: boolean;
  noteCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export default function Dashboard() {
  const { data: session, update: updateSession } = useSession();
  const isMac = useIsMac();
  const [currentView, setCurrentView] = useState<View>("all");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [folders, setFolders] = useState<DashboardFolder[]>([]);
  const [archivedFolders, setArchivedFolders] = useState<DashboardFolder[]>([]);
  const [folderDialog, setFolderDialog] = useState<{ mode: "create" | "rename"; id?: string; name: string } | null>(null);
  const [folderHeaderMenuOpen, setFolderHeaderMenuOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletedTodos, setDeletedTodos] = useState<{ id: string; title: string; description?: string | null; priority: string; isCompleted: boolean; createdAt?: string }[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [vaultSearchQuery, setVaultSearchQuery] = useState("");
  const [folderNames, setFolderNames] = useState<Record<string, string>>({});
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [userName, setUserName] = useState<string>("");

  useEffect(() => {
    if (session?.user?.name) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUserName(session.user.name);
    }
  }, [session?.user?.name]);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);


  // Vault
  const {
    state: vaultState,
    metadata: vaultMetadata,
    dek,
    previousWrapWarning,
    lock,
    revokePreviousWrap,
    refresh: refreshVault,
  } = useVault();
  const vaultUnlocked = vaultState === "unlocked";
  const hasVault = vaultMetadata !== null;
  const vaultChecked = vaultState !== "loading";
  const [vaultUnlockModalOpen, setVaultUnlockModalOpen] = useState(false);
  const pendingVaultLockRef = useRef<{ id: string; title: string; content: string; tags: string } | null>(null);
  const [recoveryKeyToShow, setRecoveryKeyToShow] = useState<string | null>(null);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [deleteVaultOpen, setDeleteVaultOpen] = useState(false);

  const { addToast } = useToast();

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: "vault" | "unlock" | "bin" | "delete" | "deleteVault";
    id: string;
    currentVal?: boolean;
  } | null>(null);

  const [lockVaultConfirm, setLockVaultConfirm] = useState(false);
  const [binOtp, setBinOtp] = useState<{ mode: "note" | "bin"; noteId?: string; lockedCount?: number } | null>(null);
  const [sortOption, setSortOption] = useState<SortOption>("updated");
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "kanban">("grid");

  const handleNewNote = useCallback(() => { setEditingNote(null); setEditorOpen(true); }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key === "n") {
        e.preventDefault();
        handleNewNote();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setIsSettingsOpen(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "V") {
        e.preventDefault();
        handleViewChange("vault");
      }
      if (e.key === "?" && !isTyping) {
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleNewNote]);


  const userId = (session?.user as { id?: string })?.id as string | undefined;

  useEffect(() => {
    try {
      localStorage.removeItem("note-editor-draft");
      localStorage.removeItem("note-editor-draft:anon");
    } catch { /* noop */ }
  }, []);

  const fetchNotes = useCallback(async (silent = false) => {
    if (currentView === "vault" && !vaultUnlocked) return;
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams();
      if (currentView === "bin") params.set("trash", "true");
      if (currentView === "vault") params.set("vault", "true");
      if (currentView === "archive") params.set("archived", "true");
      if (currentView === "folder" && activeFolderId) params.set("folder", activeFolderId);
      if (currentView === "vault" && activeFolderId) params.set("folder", activeFolderId);
      // Server-side search only for non-vault views
      if (debouncedQuery && currentView !== "vault") params.set("search", debouncedQuery);
      // Server-side tag filter for non-vault views
      if (activeTag && currentView !== "vault") params.set("tag", activeTag);

      const res = await fetch(`/api/notes?${params.toString()}`);
      if (!res.ok) {
        addToast("error", "Failed to load notes. Please refresh.");
        return;
      }
      const data: Note[] = await res.json();

      if (currentView === "vault" && dek && userId) {
        const decrypted = await Promise.all(
          data.map(async (note) => {
            if (note.isLocked) {
              if (!note.encryptedData) {
                // A hostile or stale server must not get a plaintext fallback.
                return {
                  ...note,
                  title: "Encrypted vault note",
                  content: "This note has no decryptable ciphertext.",
                  tags: "",
                };
              }
              try {
                const { title, content, tags } = await decryptNoteV2(
                  dek,
                  userId,
                  note.id,
                  note.encryptedData
                );
                return { ...note, title, content, tags };
              } catch {
                return {
                  ...note,
                  title: "Encrypted vault note",
                  content: "Decryption failed.",
                  tags: "",
                };
              }
            }
            return note;
          })
        );
        setNotes(decrypted);
      } else {
        setNotes(data);
      }
    } catch {
      addToast("error", "Network error. Check your connection.");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentView, debouncedQuery, activeTag, activeFolderId, dek, userId, vaultUnlocked]);

  const fetchFolders = useCallback(async () => {
    try {
      const res = await fetch("/api/folders");
      if (!res.ok) return;
      const data: FolderRecord[] = await res.json();
      const visible = data.filter((folder) =>
        currentView === "vault" ? !!folder.encryptedName : !folder.encryptedName
      );
      const mapped = await Promise.all(
        visible.map(async (folder) => {
          let name = folder.name;
          if (folder.encryptedName) {
            if (currentView === "vault" && dek && userId) {
              try {
                name = await decryptFolderName(dek, userId, folder.id, folder.encryptedName);
              } catch {
                name = "Encrypted folder";
              }
            } else {
              name = "Encrypted folder";
            }
          }
          return {
            id: folder.id,
            name,
            color: folder.color ?? null,
            encryptedName: folder.encryptedName ?? null,
            isArchived: folder.isArchived ?? false,
            noteCount: folder.noteCount ?? 0,
            createdAt: folder.createdAt ?? "",
            updatedAt: folder.updatedAt ?? "",
          };
        })
      );
      setFolders(mapped);
      setFolderNames(Object.fromEntries(mapped.map((folder) => [folder.id, folder.name])));
    } catch {
      /* folder list is non-critical */
    }
  }, [currentView, dek, userId]);

  const fetchArchivedFolders = useCallback(async () => {
    try {
      const res = await fetch("/api/folders?archived=true");
      if (!res.ok) return;
      const data: FolderRecord[] = await res.json();
      const mapped = await Promise.all(
        data.map(async (folder) => {
          let name = folder.name;
          if (folder.encryptedName && dek && userId) {
            try {
              name = await decryptFolderName(dek, userId, folder.id, folder.encryptedName);
            } catch {
              name = "Encrypted folder";
            }
          }
          return {
            id: folder.id,
            name,
            color: folder.color ?? null,
            encryptedName: folder.encryptedName ?? null,
            isArchived: true,
            noteCount: folder.noteCount ?? 0,
            createdAt: folder.createdAt ?? "",
            updatedAt: folder.updatedAt ?? "",
          };
        })
      );
      setArchivedFolders(mapped);
    } catch {
      /* ignore */
    }
  }, [dek, userId]);

  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchFolders();
    if (currentView === "archive") void fetchArchivedFolders();
  }, [userId, currentView, fetchFolders, fetchArchivedFolders]);

  // Fetch deleted todos when entering bin view
  useEffect(() => {
    if (currentView !== "bin") return;
    let cancelled = false;
    fetch("/api/todos?trash=true")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setDeletedTodos(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setDeletedTodos([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentView]);

  const handleRestoreTodo = async (id: string) => {
    setDeletedTodos((prev) => prev.filter((t) => t.id !== id));
    await fetch(`/api/todos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDeleted: false }),
    });
  };

  const handleDeleteTodoPermanent = async (id: string) => {
    setDeletedTodos((prev) => prev.filter((t) => t.id !== id));
    await fetch(`/api/todos/${id}`, { method: "DELETE" });
  };

  useEffect(() => {
    if (!userId) return;
    if (currentView === "vault" && !vaultUnlocked) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchNotes();
  }, [userId, currentView, debouncedQuery, activeTag, vaultUnlocked, fetchNotes]);

  const handleSaveNote = async (
    id: string | null,
    title: string,
    content: string,
    isPinned: boolean,
    isLocked: boolean,
    color: NoteColor,
    tags: string,
    folderId: string | null
  ) => {
    setIsSaving(true);
    try {
      const noteId = id ?? crypto.randomUUID();
      let encryptedData: string | null = null;
      let storedTitle = title;
      let storedContent = content;
      let storedTags = tags;

      if (isLocked) {
        if (!dek || !userId) {
          addToast("error", "Vault is locked. Cannot save encrypted note.");
          setIsSaving(false);
          return;
        }
        encryptedData = await encryptNoteV2(dek, userId, noteId, { title, content, tags });
        storedTitle = "";
        storedContent = "";
        storedTags = "";
      }

      const payload = { id: noteId, title: storedTitle, content: storedContent, encryptedData, isPinned, isLocked, color, tags: storedTags, folderId };
      const res = await fetch(id ? `/api/notes/${id}` : "/api/notes", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        addToast("error", data.error || "Failed to save note.");
        return;
      }
      const saved = await res.json().catch(() => null);
      if (id && saved) {
        // Update the note in-place — no loading flash, modal stays open for auto-save
        setNotes((prev) =>
          prev.map((n) =>
            n.id === id
              ? {
                  ...n,
                  title: isLocked ? title : (saved.title ?? storedTitle),
                  content: isLocked ? content : (saved.content ?? storedContent),
                  isPinned: saved.isPinned ?? isPinned,
                  isLocked: saved.isLocked ?? isLocked,
                  color: saved.color ?? color,
                  tags: isLocked ? tags : (saved.tags ?? tags),
                  folderId: saved.folderId ?? folderId,
                  updatedAt: saved.updatedAt ?? n.updatedAt,
                }
              : n
          )
        );
      } else {
        // New note — silent fetch so no loading spinner interrupts the UI
        fetchNotes(true);
      }
    } catch {
      addToast("error", "Failed to save note. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePinToggle = async (id: string, currentVal: boolean) => {
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !currentVal }),
      });
      if (!res.ok) { addToast("error", "Failed to update note"); return; }
      fetchNotes();
    } catch {
      addToast("error", "Failed to update note");
    }
  };

  const executeLockToggle = async (id: string, currentVal: boolean) => {
    try {
      const movingToVault = !currentVal;
      const note = notes.find((n) => n.id === id);

      if (movingToVault) {
        if (!dek || !userId) { addToast("error", "Vault is locked"); return; }
        if (!note) return;
        const encryptedData = await encryptNoteV2(dek, userId, note.id, {
          title: note.title,
          content: note.content,
          tags: note.tags ?? "",
        });
        const res = await fetch(`/api/notes/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "",
            content: "",
            tags: "",
            encryptedData,
            isLocked: true,
            folderId: null,
          }),
        });
        if (!res.ok) { addToast("error", "Failed to move note to vault"); return; }
        fetchNotes();
        return;
      }

      if (!note || !note.encryptedData || !dek || !userId) {
        addToast("error", "Vault is locked");
        return;
      }
      const { title, content, tags } = await decryptNoteV2(
        dek,
        userId,
        note.id,
        note.encryptedData
      );
      const res = await fetch(`/api/notes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, tags, encryptedData: null, isLocked: false, folderId: null }),
      });
      if (!res.ok) { addToast("error", "Failed to remove note from vault"); return; }
      fetchNotes();
    } catch {
      addToast("error", "Failed to update note");
    }
  };

  const handleLockToggle = (id: string, currentVal: boolean) => {
    if (!currentVal) {
      if (!hasVault) { handleViewChange("vault"); return; }
      if (!vaultUnlocked) {
        const note = notes.find((n) => n.id === id);
        if (note) pendingVaultLockRef.current = { id: note.id, title: note.title, content: note.content, tags: note.tags ?? "" };
        setVaultUnlockModalOpen(true);
        return;
      }
      setConfirmAction({ type: "vault", id, currentVal });
    } else {
      setConfirmAction({ type: "unlock", id, currentVal });
    }
  };

  const executeDeleteToggle = async (id: string, currentVal: boolean) => {
    try {
      const movingToBin = !currentVal;
      const note = notes.find((n) => n.id === id);
      const isVaultNote = note?.isLocked ?? false;

      if (movingToBin && isVaultNote) {
        // Keep the ciphertext intact; the bin shows an encrypted placeholder.
        await fetch(`/api/notes/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDeleted: true }),
        });
      } else {
        await fetch(`/api/notes/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDeleted: !currentVal }),
        });
      }
      fetchNotes();
    } catch {
      addToast("error", "Failed to update note");
    }
  };

  const handleDeleteToggle = (id: string, currentVal: boolean) => {
    if (!currentVal) setConfirmAction({ type: "bin", id, currentVal });
    else executeDeleteToggle(id, currentVal);
  };

  const handleDeletePermanent = (id: string) => {
    const note = notes.find((n) => n.id === id);
    if (note?.isLocked) {
      setBinOtp({ mode: "note", noteId: id });
      return;
    }
    addToast("deleted", "Note permanently deleted");
    void executeDeletePermanent(id);
  };

  const executeDeletePermanent = async (id: string, code?: string) => {
    const res = await fetch(`/api/notes/${id}`, {
      method: "DELETE",
      headers: code ? { "Content-Type": "application/json" } : undefined,
      body: code ? JSON.stringify({ code, confirm: "DELETE_NOTE" }) : undefined,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const message = data.error || "Failed to delete note";
      if (code) throw new Error(message);
      addToast("error", message);
      return;
    }
    fetchNotes();
  };

  const executeEmptyBin = async (code: string) => {
    const res = await fetch("/api/notes/empty-bin", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, confirm: "EMPTY_BIN" }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Failed to empty bin");
    }
    const data = await res.json().catch(() => ({ lockedCount: 0 }));
    await Promise.all(
      deletedTodos.map((t) => fetch(`/api/todos/${t.id}`, { method: "DELETE" }))
    );
    setDeletedTodos([]);
    addToast(
      "deleted",
      data.lockedCount
        ? `Bin emptied; ${data.lockedCount} locked note${data.lockedCount === 1 ? "" : "s"} kept.`
        : "Recycle Bin emptied"
    );
    fetchNotes();
  };

  const handleDeleteVault = () => setDeleteVaultOpen(true);
  const handleDeleteAccount = () => setDeleteAccountModalOpen(true);
  const handleEmptyBin = () =>
    setBinOtp({ mode: "bin", lockedCount: notes.filter((n) => n.isLocked).length });

  const lockVault = useCallback(() => {
    lock();
    setNotes([]);
    setEditingNote(null);
    setEditorOpen(false);
    setVaultSearchQuery("");
    try {
      localStorage.removeItem("note-editor-draft");
      localStorage.removeItem("note-editor-draft:anon");
      if (userId) localStorage.removeItem(`note-editor-draft:${userId}`);
    } catch { /* noop */ }
    if (currentView === "vault") setCurrentView("all");
  }, [lock, currentView, userId]);

  const handleLockVault = () => lockVault();

  // Export note from card (quick export as .md)
  const handleCardExport = (id: string, format: "md" | "txt") => {
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    const ext = format;
    const body = format === "md"
      ? `# ${note.title || "Untitled"}\n\n${note.content}`
      : `${note.title || "Untitled"}\n${"=".repeat((note.title || "Untitled").length)}\n\n${note.content}`;
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(note.title || "note").replace(/[^a-z0-9]/gi, "_").toLowerCase()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    addToast("success", `Exported as .${ext}`);
  };

  // Vault auto-lock after 10 minutes of inactivity
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const INACTIVITY_MS = 10 * 60 * 1000;

  const resetInactivityTimer = useCallback(() => {
    if (!vaultUnlocked) return;
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    inactivityTimerRef.current = setTimeout(() => {
      lockVault();
      addToast("vault", "Vault locked due to inactivity");
    }, INACTIVITY_MS);
  }, [vaultUnlocked, lockVault, addToast, INACTIVITY_MS]);

  useEffect(() => {
    if (!vaultUnlocked) return;
    const events = ["mousemove", "keydown", "touchstart", "click"];
    events.forEach((e) => window.addEventListener(e, resetInactivityTimer, { passive: true }));
    resetInactivityTimer();
    return () => {
      events.forEach((e) => window.removeEventListener(e, resetInactivityTimer));
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    };
  }, [vaultUnlocked, resetInactivityTimer]);

  const handleDuplicate = async (id: string) => {
    try {
      const res = await fetch(`/api/notes/${id}/duplicate`, { method: "POST" });
      if (res.ok) { addToast("duplicate", "Note duplicated"); fetchNotes(); }
      else { const d = await res.json(); addToast("error", d.error || "Failed to duplicate note"); }
    } catch { addToast("error", "Failed to duplicate note"); }
  };

  const handleEditNote = (note: Note) => { setEditingNote(note); setEditorOpen(true); };
  function handleViewChange(view: View) {
    if (view === "folder") return;
    setCurrentView(view);
    setActiveFolderId(null);
    setSearchQuery("");
    setActiveTag(null);
    setVaultSearchQuery("");
    setActiveFolderId(null);
    if (view !== "bin") setDeletedTodos([]);
  }

  const createFolder = async (name: string) => {
    const id = crypto.randomUUID();
    try {
      let payload: Record<string, unknown>;
      if (currentView === "vault") {
        if (!dek || !userId) {
          addToast("error", "Unlock the vault before creating a vault folder.");
          return;
        }
        const encryptedName = await encryptFolderName(dek, userId, id, name);
        payload = { id, name: "", encryptedName };
      } else {
        payload = { id, name };
      }

      const res = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        addToast("error", data.error || "Failed to create folder.");
        return;
      }
      await fetchFolders();
      addToast("success", "Folder created");
    } catch {
      addToast("error", "Failed to create folder.");
    }
  };

  const handleOpenFolder = (id: string) => {
    const folder = folders.find((f) => f.id === id);
    setActiveFolderId(id);
    setCurrentView(folder?.encryptedName ? "vault" : "folder");
    setSearchQuery("");
    setActiveTag(null);
  };

  const handleOpenNoteById = (id: string) => {
    const note = notes.find((n) => n.id === id);
    if (note) handleEditNote(note);
  };

  const handleRenameFolder = async (id: string, name: string) => {
    try {
      const folder = folders.find((f) => f.id === id);
      let payload: Record<string, unknown>;
      if (folder?.encryptedName && dek && userId) {
        payload = { name: "", encryptedName: await encryptFolderName(dek, userId, id, name) };
      } else {
        payload = { name };
      }
      const res = await fetch(`/api/folders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        addToast("error", data.error || "Failed to rename folder");
        return;
      }
      addToast("success", "Folder renamed");
      fetchFolders();
    } catch {
      addToast("error", "Failed to rename folder");
    }
  };

  const setNoteArchived = async (id: string, archived: boolean, opts?: { refresh?: boolean }) => {
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: archived }),
      });
      if (!res.ok) {
        addToast("error", archived ? "Failed to archive note" : "Failed to restore note");
        return;
      }
      if (opts?.refresh !== false) {
        fetchNotes(true);
        fetchFolders();
      }
    } catch {
      addToast("error", "Failed to update note");
    }
  };

  const handleArchiveNote = (note: Note) => {
    if (note.isArchived) {
      addToast("archive", `"${note.title || "Untitled"}" is already archived`);
      return;
    }
    void setNoteArchived(note.id, true, { refresh: false });
  };

  const handleUnarchiveNote = (note: Note) => {
    void setNoteArchived(note.id, false);
  };

  const handleArchiveSettled = (note: Note) => {
    fetchNotes(true);
    fetchFolders();
    addToast("archive", `"${note.title || "Untitled"}" archived`, {
      actionLabel: "Undo",
      onAction: () => void setNoteArchived(note.id, false),
    });
  };

  const handleRestoreFolder = async (id: string) => {
    try {
      const res = await fetch(`/api/folders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: false }),
      });
      if (!res.ok) {
        addToast("error", "Failed to restore folder");
        return;
      }
      addToast("success", "Folder restored");
      fetchFolders();
      fetchArchivedFolders();
      fetchNotes(true);
    } catch {
      addToast("error", "Failed to restore folder");
    }
  };

  const handleArchiveFolder = async (id: string) => {
    try {
      const res = await fetch(`/api/folders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: true }),
      });
      if (!res.ok) {
        addToast("error", "Failed to archive folder");
        return;
      }
      if (activeFolderId === id) handleViewChange("all");
      addToast("archive", "Folder archived");
      fetchFolders();
      fetchNotes(true);
    } catch {
      addToast("error", "Failed to archive folder");
    }
  };

  const handleDeleteFolder = async (folder: DashboardFolder) => {
    try {
      const res = await fetch(`/api/folders/${folder.id}`, { method: "DELETE" });
      if (!res.ok) {
        addToast("error", "Failed to delete folder");
        return;
      }
      const data = await res.json().catch(() => ({ movedNoteIds: [] as string[] }));
      const movedNoteIds: string[] = Array.isArray(data.movedNoteIds) ? data.movedNoteIds : [];

      if (activeFolderId === folder.id) handleViewChange("all");

      addToast("success", `Folder "${folder.name}" deleted`, {
        description: movedNoteIds.length
          ? `${movedNoteIds.length} ${movedNoteIds.length === 1 ? "note moved" : "notes moved"} to All notes`
          : "The folder was empty",
        actionLabel: "Undo",
        onAction: () => void handleUndoDeleteFolder(folder, movedNoteIds),
        duration: 7000,
      });

      fetchFolders();
      fetchNotes(true);
    } catch {
      addToast("error", "Failed to delete folder");
    }
  };

  const handleUndoDeleteFolder = async (folder: DashboardFolder, noteIds: string[]) => {
    try {
      const newId = crypto.randomUUID();
      let payload: Record<string, unknown>;
      if (folder.encryptedName && dek && userId) {
        payload = {
          id: newId,
          name: "",
          encryptedName: await encryptFolderName(dek, userId, newId, folder.name),
        };
      } else {
        payload = { id: newId, name: folder.name, color: folder.color };
      }
      const res = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        addToast("error", "Failed to restore folder");
        return;
      }
      await Promise.all(
        noteIds.map((id) =>
          fetch(`/api/notes/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ folderId: newId }),
          })
        )
      );
      addToast("success", `Folder "${folder.name}" restored`);
      fetchFolders();
      fetchNotes(true);
    } catch {
      addToast("error", "Failed to restore folder");
    }
  };

  const handleMoveNoteToFolder = async (id: string, folderId: string | null) => {
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      if (!res.ok) {
        addToast("error", "Failed to move note");
        return;
      }
      const folderName = folderId ? folders.find((f) => f.id === folderId)?.name : null;
      addToast("success", folderName ? `Note moved to "${folderName}"` : "Note removed from folder");
      fetchNotes(true);
      fetchFolders();
    } catch {
      addToast("error", "Failed to move note");
    }
  };

  const handleUpdateNoteTags = async (noteId: string, newTags: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: newTags }),
      });
      if (!res.ok) { addToast("error", "Failed to move note"); return; }
      fetchNotes();
    } catch {
      addToast("error", "Failed to move note");
    }
  };

  // Collect all unique tags from current notes (for tag filter bar)
  const allTags = Array.from(
    new Set(
      notes
        .flatMap((n) => (n.tags ? n.tags.split(",").filter(Boolean) : []))
    )
  );

  // Client-side vault search filter
  const searchedNotes = currentView === "vault" && vaultSearchQuery
    ? notes.filter((n) => {
        const q = vaultSearchQuery.toLowerCase();
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q)
        );
      })
    : notes;

  const displayedNotes = activeFolderId === null
    ? searchedNotes
    : activeFolderId === "scattered"
      ? searchedNotes.filter((note) => !note.folderId)
      : searchedNotes.filter((note) => note.folderId === activeFolderId);

  const viewConfig = {
    all:   { title: "All Notes",    icon: FileText,    iconColor: "text-blue-400",    emptyText: "No notes yet. Create your first note!" },
    todos: { title: "To-Do Lists",  icon: CheckSquare, iconColor: "text-emerald-400", emptyText: "No tasks found." },
    vault: { title: "Secret Vault", icon: Lock,        iconColor: "text-amber-400",   emptyText: "Your vault is empty. Lock notes to keep them private." },
    bin:   { title: "Recycle Bin",  icon: Trash2,      iconColor: "text-red-400",     emptyText: "Recycle bin is empty." },
    nora:  { title: "Nora AI",      icon: Bot,         iconColor: "text-accent", emptyText: "" },
    archive: { title: "Archive",    icon: Archive,     iconColor: "text-amber-400",   emptyText: "Nothing archived yet." },
  };

  const activeFolder = folders.find((f) => f.id === activeFolderId) ?? null;

  // The folder view is not a member of viewConfig — it renders its own breadcrumb.
  const viewMeta = currentView === "folder"
    ? {
        title: activeFolder?.name ?? "Folder",
        icon: Folder,
        iconColor: "text-white/50",
        emptyText: "This folder is empty.",
      }
    : viewConfig[currentView];

  const sortedNotes = [...displayedNotes].sort((a, b) => {
    if (sortOption === "title") return (a.title || "").localeCompare(b.title || "");
    if (sortOption === "created") return new Date(b.createdAt || b.updatedAt).getTime() - new Date(a.createdAt || a.updatedAt).getTime();
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const pinnedNotes = sortedNotes.filter((n) => n.isPinned);
  const unpinnedNotes = sortedNotes.filter((n) => !n.isPinned);
  const hasPinnedDivider = pinnedNotes.length > 0 && unpinnedNotes.length > 0 && currentView !== "bin";
  const ViewIcon = viewMeta.icon;

  // The Folders band belongs to the All-notes view only, and only when folders exist.
  const showFoldersBand = currentView === "all" && folders.length > 0;
  const showArchivedFolders = currentView === "archive" && archivedFolders.length > 0;

  // Note counts for sidebar
  const noteCounts: { all: number; vault: number; bin: number; todos?: number; archive?: number } = { all: 0, vault: 0, bin: 0 };
  if (currentView === "all") noteCounts.all = notes.length;
  else if (currentView === "vault") noteCounts.vault = notes.length;
  else if (currentView === "bin") noteCounts.bin = notes.length;
  else if (currentView === "archive") noteCounts.archive = notes.length;

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      <Sidebar
        currentView={currentView}
        onViewChange={handleViewChange}
        onNewNote={handleNewNote}
        onOpenSettings={() => setIsSettingsOpen(true)}
        hasVault={hasVault}
        onDeleteVault={handleDeleteVault}
        onDeleteAccount={handleDeleteAccount}
        user={{ name: userName || session?.user?.name, email: session?.user?.email }}
        noteCounts={noteCounts}
        folders={folders}
        activeFolderId={activeFolderId}
        onOpenFolder={handleOpenFolder}
        onNewFolder={() => setFolderDialog({ mode: "create", name: "" })}
      />


      <main className="flex-1 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 px-6 py-4 border-b border-white/5 bg-[#0e1016]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <ViewIcon size={22} className={viewMeta.iconColor} />
              {currentView === "folder" ? (
                <h1 className="text-xl font-bold text-white flex items-center gap-2">
                  <button
                    onClick={() => handleViewChange("all")}
                    className="text-white/40 hover:text-white transition-colors"
                  >
                    All notes
                  </button>
                  <span className="text-white/20">/</span>
                  <span className="truncate max-w-[16rem]">{activeFolder?.name ?? "Folder"}</span>
                </h1>
              ) : (
                <h1 className="text-xl font-bold text-white">{viewMeta.title}</h1>
              )}
              {!loading && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-white/40 font-medium">
                  {displayedNotes.length}
                </span>
              )}
              {currentView === "vault" && vaultUnlocked && (
                <button onClick={() => setChangePasswordOpen(true)}
                  className="group relative overflow-hidden ml-2 flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs font-semibold text-white/60 bg-white/5 border border-white/10 transition-all duration-200 hover:bg-white/10 hover:text-white/80">
                  <KeyRound size={13} className="relative z-10" />
                  <span className="relative z-10">Change Password</span>
                </button>
              )}
              {currentView === "vault" && vaultUnlocked && (
                <button onClick={() => setLockVaultConfirm(true)}
                  className="group relative overflow-hidden ml-2 flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 transition-all duration-200 hover:bg-amber-500/20 hover:border-amber-500/40">
                  <div className="absolute inset-0 pointer-events-none z-0">
                    <div className="absolute -inset-full top-0 block w-1/2 h-full bg-gradient-to-r from-transparent via-amber-400/[0.15] to-transparent skew-x-12 transform -translate-x-full transition-transform duration-700 ease-out group-hover:translate-x-[400%]" />
                  </div>
                  <LockKeyhole size={13} className="relative z-10" />
                  <span className="relative z-10">Lock Vault</span>
                </button>
              )}
              {currentView === "bin" && !loading && (notes.length > 0 || deletedTodos.length > 0) && (
                <div className="ml-2">
                  <HoldToDelete
                    label="Empty Bin"
                    doneLabel="Emptied"
                    onConfirm={() => {
                      handleEmptyBin();
                    }}
                  />
                </div>
              )}

              {currentView === "all" && (
                <div className="flex items-center gap-2 ml-1">
                  <button
                    onClick={() => setFolderDialog({ mode: "create", name: "" })}
                    className="flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold text-white/70 border border-white/10 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <FolderPlus size={14} />
                    New folder
                  </button>
                  <button
                    onClick={handleNewNote}
                    className="hidden sm:flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold bg-accent text-white hover:opacity-90 transition-opacity"
                  >
                    <Plus size={14} />
                    New note
                  </button>
                </div>
              )}

              {currentView === "folder" && activeFolder && (
                <div className="flex items-center gap-2 ml-1">
                  <button
                    onClick={handleNewNote}
                    className="flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold bg-accent text-white hover:opacity-90 transition-opacity"
                  >
                    <Plus size={14} />
                    New note
                  </button>
                  <div className="relative">
                    <button
                      aria-label="Folder actions"
                      aria-haspopup="menu"
                      aria-expanded={folderHeaderMenuOpen}
                      onClick={() => setFolderHeaderMenuOpen((v) => !v)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/5 transition-colors"
                    >
                      <MoreHorizontal size={16} />
                    </button>
                    {folderHeaderMenuOpen && (
                      <>
                        <div className="fixed inset-0 z-10" onClick={() => setFolderHeaderMenuOpen(false)} />
                        <div
                          role="menu"
                          className="absolute left-0 top-10 z-20 glass-panel border border-white/10 rounded-xl p-1 min-w-[180px] shadow-xl"
                        >
                          <button
                            role="menuitem"
                            onClick={() => {
                              setFolderHeaderMenuOpen(false);
                              setFolderDialog({ mode: "rename", id: activeFolder.id, name: activeFolder.name });
                            }}
                            className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors"
                          >
                            <Pencil size={13} />
                            Rename
                          </button>
                          <button
                            role="menuitem"
                            onClick={() => {
                              setFolderHeaderMenuOpen(false);
                              void handleArchiveFolder(activeFolder.id);
                            }}
                            className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-white/60 hover:text-white hover:bg-white/5 transition-colors"
                          >
                            <Archive size={13} />
                            Archive
                          </button>
                          <div className="px-1 pt-1 pb-0.5">
                            <HoldToDelete
                              className="w-full"
                              label="Hold to delete folder"
                              doneLabel="Deleted"
                              onConfirm={() => {
                                setFolderHeaderMenuOpen(false);
                                void handleDeleteFolder(activeFolder);
                              }}
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {/* Unified search bar — the single focal point of the header */}
              {currentView !== "vault" && currentView !== "nora" && (
                <div className="relative flex items-center w-full sm:w-80">
                  {/* Sort — quiet icon tucked left of search, only on note views */}
                  {currentView !== "bin" && currentView !== "todos" && (
                    <div className="relative shrink-0">
                      <button
                        onClick={() => setShowSortMenu((v) => !v)}
                        title="Sort"
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center text-white/25 hover:text-white/60 transition-colors"
                      >
                        <ArrowUpDown size={13} />
                      </button>
                      {showSortMenu && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setShowSortMenu(false)} />
                          <div className="absolute left-0 top-12 z-20 glass-panel border border-white/10 rounded-xl p-1 min-w-[150px] shadow-xl">
                            {(["updated", "created", "title"] as SortOption[]).map((opt) => (
                              <button key={opt} onClick={() => { setSortOption(opt); setShowSortMenu(false); }}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors ${sortOption === opt ? "text-accent bg-accent-soft" : "text-white/60 hover:text-white hover:bg-white/5"}`}>
                                {opt === "updated" ? "Last edited" : opt === "created" ? "Date created" : "Title A–Z"}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <Input
                    placeholder={currentView === "todos" ? "Search notes..." : "Search notes..."}
                    variant="flat"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    classNames={{
                      inputWrapper: `glass-input h-10 ${currentView !== "bin" && currentView !== "todos" ? "pl-8" : ""}`,
                      input: "text-white text-sm placeholder:text-white/25",
                    }}
                  />

                  {/* ⌘K hint — opens command palette, lives inside search bar right edge */}
                  <button
                    onClick={() => setIsCommandPaletteOpen(true)}
                    title={`Command Palette (${isMac ? "⌘" : "Ctrl"}+K)`}
                    className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-white/20 bg-white/[0.04] border border-white/[0.06] hover:text-white/50 hover:bg-white/[0.08] hover:border-white/[0.12] transition-all duration-150 cursor-pointer z-10"
                  >
                    {isMac ? "⌘" : "Ctrl"} K
                  </button>
                </div>
              )}

              {/* Vault search — shown when vault is unlocked */}
              {currentView === "vault" && vaultUnlocked && (
                <div className="relative flex items-center w-full sm:w-80">
                  <Input
                    placeholder="Search vault..."
                    variant="flat"
                    value={vaultSearchQuery}
                    onChange={(e) => setVaultSearchQuery(e.target.value)}
                    startContent={<Search size={14} className="text-white/25" />}
                    classNames={{
                      inputWrapper: "glass-input h-10",
                      input: "text-white text-sm placeholder:text-white/25",
                    }}
                  />
                  <button
                    onClick={() => setIsCommandPaletteOpen(true)}
                    title={`Command Palette (${isMac ? "⌘" : "Ctrl"}+K)`}
                    className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-white/20 bg-white/[0.04] border border-white/[0.06] hover:text-white/50 hover:bg-white/[0.08] hover:border-white/[0.12] transition-all duration-150 cursor-pointer z-10"
                  >
                    {isMac ? "⌘" : "Ctrl"} K
                  </button>
                </div>
              )}

              {/* Vault locked — still show command palette hint */}
              {currentView === "vault" && !vaultUnlocked && (
                <button
                  onClick={() => setIsCommandPaletteOpen(true)}
                  title={`Command Palette (${isMac ? "⌘" : "Ctrl"}+K)`}
                  className="hidden sm:flex items-center gap-1.5 px-3 h-10 rounded-xl text-white/20 bg-white/[0.03] border border-white/[0.06] hover:text-white/40 hover:bg-white/[0.06] transition-all duration-200 shrink-0"
                >
                  <Search size={13} className="text-white/20" />
                  <kbd className="text-[10px] font-medium">{isMac ? "⌘" : "Ctrl"} K</kbd>
                </button>
              )}
            </div>
          </div>

          {previousWrapWarning && currentView === "vault" && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              <span>This vault was unlocked with the previous key. Change your password to restore the current key.</span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={async () => {
                    try {
                      await revokePreviousWrap();
                      addToast("vault", "The old password has been revoked.");
                    } catch (err) {
                      addToast(
                        "error",
                        err instanceof Error ? err.message : "Could not revoke the old password."
                      );
                    }
                  }}
                  className="font-semibold underline underline-offset-2"
                >
                  Revoke old password
                </button>
                <button onClick={() => setChangePasswordOpen(true)} className="font-semibold underline underline-offset-2">
                  Change password
                </button>
              </div>
            </div>
          )}

          {/* Tag filter bar — shown when tags exist in current view */}
          {currentView !== "bin" && currentView !== "nora" && allTags.length > 0 && (
            <div className="flex items-center gap-2 mt-3 overflow-x-auto pb-1 scrollbar-hide">
              <Tag size={12} className="text-white/30 shrink-0" />
              {allTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                  className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all duration-200 border ${
                    activeTag === tag
                      ? "bg-accent-soft border-accent/40 text-accent"
                      : "bg-white/5 border-white/10 text-white/40 hover:text-white/70 hover:bg-white/10"
                  }`}
                >
                  #{tag}
                  {activeTag === tag && <X size={10} className="ml-0.5" />}
                </button>
              ))}
            </div>
          )}
        </header>

        <div className="flex-1 p-6 pb-24 md:pb-6 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div key={currentView} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="w-full h-full">
              {currentView === "nora" ? (
                <NoraSection />
              ) : currentView === "todos" ? (
                <TodoList onNotify={(msg, type) => addToast(type === "error" ? "bin" : "success", msg)} />
              ) : currentView === "vault" && !vaultUnlocked && vaultChecked ? (
                <VaultLock onRecoveryKey={setRecoveryKeyToShow} />
              ) : currentView === "vault" && !vaultUnlocked && !vaultChecked ? (
                <div className="flex items-center justify-center h-64"><CustomSpinner size={48} /></div>
              ) : loading ? (
                <div className="flex items-center justify-center h-64"><CustomSpinner size={48} /></div>
              ) : sortedNotes.length === 0 && !(currentView === "bin" && deletedTodos.length > 0) && !showFoldersBand && !showArchivedFolders ? (
                <div className="flex flex-col items-center justify-center h-64 text-center p-4 gap-4">
                  <p className="text-white/40 text-sm max-w-sm">
                    {activeTag ? `No notes tagged with #${activeTag}.` :
                     vaultSearchQuery ? "No vault notes match your search." :
                     viewMeta.emptyText}
                  </p>
                  {(currentView === "all" || currentView === "vault" || currentView === "folder") && !activeTag && !vaultSearchQuery && (
                    <button onClick={handleNewNote}
                      className="md:hidden btn-sheen flex items-center gap-2 px-5 h-10 rounded-xl bg-primary text-white text-sm font-semibold shadow-lg shadow-black/30">
                      <Plus size={16} />
                      {currentView === "vault" ? "Add to Vault" : "Create Note"}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  {showFoldersBand && (
                    <div>
                      <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-3 px-1">Folders</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {folders.map((folder) => (
                          <FolderTile
                            key={folder.id}
                            folder={folder}
                            notes={notes.filter((n) => n.folderId === folder.id)}
                            onOpen={() => handleOpenFolder(folder.id)}
                            onOpenNote={handleOpenNoteById}
                            onRename={() => setFolderDialog({ mode: "rename", id: folder.id, name: folder.name })}
                            onArchive={() => void handleArchiveFolder(folder.id)}
                            onDelete={() => void handleDeleteFolder(folder)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {showArchivedFolders && (
                    <div>
                      <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-3 px-1">Archived folders</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {archivedFolders.map((folder) => (
                          <FolderTile
                            key={folder.id}
                            folder={folder}
                            notes={[]}
                            archived
                            onOpen={() => handleOpenFolder(folder.id)}
                            onOpenNote={handleOpenNoteById}
                            onRename={() => setFolderDialog({ mode: "rename", id: folder.id, name: folder.name })}
                            onRestore={() => void handleRestoreFolder(folder.id)}
                            onDelete={() => void handleDeleteFolder(folder)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <AnimatePresence mode="popLayout">
                    {hasPinnedDivider && (
                      <div key="pinned-section">
                        <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-3 px-1">Pinned</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                          {pinnedNotes.map((note) => (
                            <motion.div key={note.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }}>
                              <NoteCard note={note} view={currentView} onEdit={handleEditNote} onPinToggle={handlePinToggle} onLockToggle={handleLockToggle} onDeleteToggle={handleDeleteToggle} onDeletePermanent={handleDeletePermanent} onDuplicate={handleDuplicate} onExport={handleCardExport} folderName={note.folderId ? folderNames[note.folderId] : undefined} onMoveToFolder={handleMoveNoteToFolder} folders={folders} onArchive={currentView === "archive" ? undefined : handleArchiveNote} onUnarchive={handleUnarchiveNote} onArchiveSettled={handleArchiveSettled} />
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    )}
                    {hasPinnedDivider && (
                      <div key="others-section">
                        <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-3 px-1">Others</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                          {unpinnedNotes.map((note) => (
                            <motion.div key={note.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }}>
                              <NoteCard note={note} view={currentView} onEdit={handleEditNote} onPinToggle={handlePinToggle} onLockToggle={handleLockToggle} onDeleteToggle={handleDeleteToggle} onDeletePermanent={handleDeletePermanent} onDuplicate={handleDuplicate} onExport={handleCardExport} folderName={note.folderId ? folderNames[note.folderId] : undefined} onMoveToFolder={handleMoveNoteToFolder} folders={folders} onArchive={currentView === "archive" ? undefined : handleArchiveNote} onUnarchive={handleUnarchiveNote} onArchiveSettled={handleArchiveSettled} />
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    )}
                    {!hasPinnedDivider && sortedNotes.length > 0 && (
                      <div key="flat-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {sortedNotes.map((note) => (
                          <motion.div key={note.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }}>
                            <NoteCard note={note} view={currentView} onEdit={handleEditNote} onPinToggle={handlePinToggle} onLockToggle={handleLockToggle} onDeleteToggle={handleDeleteToggle} onDeletePermanent={handleDeletePermanent} onDuplicate={handleDuplicate} onExport={handleCardExport} folderName={note.folderId ? folderNames[note.folderId] : undefined} onMoveToFolder={handleMoveNoteToFolder} folders={folders} onArchive={currentView === "archive" ? undefined : handleArchiveNote} onUnarchive={handleUnarchiveNote} onArchiveSettled={handleArchiveSettled} />
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </AnimatePresence>

                  {/* Deleted todos section — only shown in bin view */}
                  {currentView === "bin" && deletedTodos.length > 0 && (
                    <div>
                      {sortedNotes.length > 0 && (
                        <div className="border-t border-white/5 my-2" />
                      )}
                      <p className="text-[11px] font-semibold text-white/30 uppercase tracking-widest mb-3 px-1">Tasks</p>
                      <AnimatePresence mode="popLayout">
                        <div className="flex flex-col gap-2">
                          {deletedTodos.map((todo) => {
                            const priorityColor: Record<string, string> = {
                              urgent: "text-red-400 bg-red-500/10 border-red-500/20",
                              high: "text-orange-400 bg-orange-500/10 border-orange-500/20",
                              medium: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
                              low: "text-blue-400 bg-blue-500/10 border-blue-500/20",
                            };
                            const prioClass = priorityColor[todo.priority] ?? priorityColor.medium;
                            return (
                              <motion.div
                                key={todo.id}
                                layout
                                initial={{ opacity: 0, y: -6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ duration: 0.18 }}
                                className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:bg-white/[0.06] transition-colors group"
                              >
                                <CheckSquare size={15} className="text-white/20 shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm text-white/70 truncate">{todo.title}</p>
                                  {todo.description && (
                                    <p className="text-xs text-white/30 truncate mt-0.5">{todo.description}</p>
                                  )}
                                </div>
                                <span className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${prioClass}`}>
                                  {todo.priority}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    onClick={() => handleRestoreTodo(todo.id)}
                                    title="Restore task"
                                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
                                  >
                                    Restore
                                  </button>
                                  <HoldToDelete
                                    label="Hold to delete"
                                    doneLabel="Deleted"
                                    onConfirm={() => void handleDeleteTodoPermanent(todo.id)}
                                  />
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Bin is totally empty */}
                  {currentView === "bin" && sortedNotes.length === 0 && deletedTodos.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-64 text-center p-4">
                      <p className="text-white/40 text-sm max-w-sm">{viewConfig[currentView].emptyText}</p>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

      </main>

      <NoteEditorModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        note={editingNote}
        defaultLocked={currentView === "vault"}
        folders={folders}
        defaultFolderId={activeFolderId}
        onSave={handleSaveNote}
        isSaving={isSaving}
      />

      <InstallPrompt />

      <VaultUnlockModal
        isOpen={vaultUnlockModalOpen}
        onClose={() => { setVaultUnlockModalOpen(false); pendingVaultLockRef.current = null; }}
        onUnlocked={async (unlockedDek) => {
          setVaultUnlockModalOpen(false);
          const pending = pendingVaultLockRef.current;
          pendingVaultLockRef.current = null;
          if (pending && userId) {
            try {
              const encryptedData = await encryptNoteV2(unlockedDek, userId, pending.id, {
                title: pending.title,
                content: pending.content,
                tags: pending.tags,
              });
              const res = await fetch(`/api/notes/${pending.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "", content: "", tags: "", encryptedData, isLocked: true, folderId: null }),
              });
              if (res.ok) { addToast("vault", "Note moved to Secret Vault"); fetchNotes(); }
              else addToast("error", "Failed to move note to vault");
            } catch { addToast("error", "Failed to encrypt note"); }
          }
        }}
      />

      <RecoveryKeyModal
        isOpen={recoveryKeyToShow !== null}
        recoveryKey={recoveryKeyToShow}
        onDone={() => setRecoveryKeyToShow(null)}
      />

      <ChangeVaultPasswordModal
        isOpen={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        onChanged={(notificationSent) =>
          addToast(
            "vault",
            notificationSent
              ? "Vault password changed. The old password works for 7 days."
              : "Password changed, but the security email could not be sent."
          )
        }
      />

      <VaultDeleteModal
        key={deleteVaultOpen ? "open" : "closed"}
        isOpen={deleteVaultOpen}
        onClose={() => setDeleteVaultOpen(false)}
        onDeleted={() => {
          setDeleteVaultOpen(false);
          setNotes([]);
          setEditingNote(null);
          setEditorOpen(false);
          if (currentView === "vault") setCurrentView("all");
          void refreshVault();
          addToast("deleted", "Vault deleted");
        }}
      />

      {confirmAction && (
        <ConfirmationModal
          isOpen={true}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => {
            if (!confirmAction) return;
            const { type, id, currentVal } = confirmAction;
            if (type === "vault")         { addToast("vault", "Note moved to Secret Vault"); executeLockToggle(id, currentVal!); }
            else if (type === "unlock")   { addToast("vault", "Note retrieved from Secret Vault"); executeLockToggle(id, currentVal!); }
            else if (type === "bin")      { addToast("bin", "Note moved to Recycle Bin"); executeDeleteToggle(id, currentVal!); }
            else if (type === "delete")   { addToast("deleted", "Note permanently deleted"); executeDeletePermanent(id); }
            else if (type === "deleteVault") { setDeleteVaultOpen(true); }
            setConfirmAction(null);
          }}
          title={
            confirmAction.type === "vault" ? "Move to Vault?" :
            confirmAction.type === "unlock" ? "Remove from Vault?" :
            confirmAction.type === "bin" ? "Move to Recycle Bin?" :
            confirmAction.type === "deleteVault" ? "Delete Vault Permanently?" :
            "Delete Permanently?"
          }
          message={
            confirmAction.type === "vault" ? "This note will be encrypted and moved to your Secret Vault. You'll need your master password to view it." :
            confirmAction.type === "unlock" ? "This note will be decrypted and moved back to All Notes." :
            confirmAction.type === "bin" ? "Move this note to the Recycle Bin? You can recover it later." :
            confirmAction.type === "deleteVault" ? "This will permanently destroy your vault and all encrypted notes inside it. This cannot be undone." :
            "Permanently delete this note? This cannot be undone."
          }
          confirmText={
            confirmAction.type === "vault" ? "Move" :
            confirmAction.type === "unlock" ? "Remove" :
            confirmAction.type === "bin" ? "Move" :
            confirmAction.type === "deleteVault" ? "Wipe Vault" :
            "Delete"
          }
          isDestructive={["delete", "deleteVault"].includes(confirmAction.type)}
        />
      )}

      <BinDeleteModal
        isOpen={binOtp !== null}
        mode={binOtp?.mode ?? "bin"}
        noteId={binOtp?.noteId}
        lockedCount={binOtp?.lockedCount}
        onClose={() => setBinOtp(null)}
        onConfirm={async (code) => {
          if (!binOtp) return;
          if (binOtp.mode === "note" && binOtp.noteId) {
            await executeDeletePermanent(binOtp.noteId, code);
          } else {
            await executeEmptyBin(code);
          }
        }}
      />

      {/* Mobile FAB — hidden on todos and bin views where it has no action */}
      <button onClick={handleNewNote}
        className={`md:hidden fixed bottom-6 right-6 z-40 group w-14 h-14 rounded-full bg-primary shadow-xl shadow-black/30 flex items-center justify-center text-white transition-all duration-200 hover:scale-110 hover:shadow-black/40 active:scale-95 overflow-hidden ${currentView === "todos" || currentView === "bin" ? "hidden" : ""}`}
        aria-label="New Note">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -inset-full top-0 block w-1/2 h-full bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-12 transform -translate-x-full transition-transform duration-700 ease-out group-hover:translate-x-[400%]" />
        </div>
        <Plus size={24} className="relative z-10" />
      </button>

      <ConfirmationModal
        isOpen={lockVaultConfirm}
        onClose={() => setLockVaultConfirm(false)}
        onConfirm={handleLockVault}
        title="Lock Vault?"
        message="This will lock the vault and clear the password from memory. You'll need to enter your master password again to access vault notes."
        confirmText="Lock Vault"
        isDestructive={false}
      />

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <CommandPalette 
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNewNote={handleNewNote}
        onNavigate={handleViewChange}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLogout={() => setLogoutConfirmOpen(true)}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={{ name: userName || session?.user?.name, email: session?.user?.email }}
        hasVault={hasVault}
        onDeleteVault={handleDeleteVault}
        onDeleteAccount={handleDeleteAccount}
        onUpdateUserName={(newName) => {
          setUserName(newName);
          if (updateSession) {
            updateSession({ name: newName });
          }
        }}
      />
      <SessionGuard />

      {/* Logout confirmation — glassy, non-destructive */}
      <ConfirmationModal
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => signOut({ callbackUrl: "/" })}
        title="Sign Out?"
        message="You'll need to sign back in to access your notes and workspace."
        confirmText="Sign Out"
        isDestructive={false}
      />

      {/* Account deletion — OTP + goodbye */}
      <DeleteAccountModal
        isOpen={deleteAccountModalOpen}
        onClose={() => setDeleteAccountModalOpen(false)}
        userEmail={session?.user?.email}
      />

      {folderDialog && (
        <FolderDialog
          isOpen
          mode={folderDialog.mode}
          initialName={folderDialog.name}
          onClose={() => setFolderDialog(null)}
          onSubmit={async (name) => {
            if (folderDialog.mode === "create") await createFolder(name);
            else if (folderDialog.id) await handleRenameFolder(folderDialog.id, name);
          }}
        />
      )}
    </div>
  );

}
