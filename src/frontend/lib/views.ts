/** The single source of truth for dashboard view identifiers. */
export type View = "all" | "vault" | "bin" | "todos" | "nora" | "archive" | "folder";

export interface FolderSummary {
  id: string;
  name: string;
  color: string | null;
  isArchived: boolean;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export const VIEW_LABELS: Record<View, string> = {
  all: "All Notes",
  todos: "To-Do Lists",
  vault: "Secret Vault",
  nora: "Nora AI",
  archive: "Archive",
  bin: "Recycle Bin",
  folder: "Folder",
};
