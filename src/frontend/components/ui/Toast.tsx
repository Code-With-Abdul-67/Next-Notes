"use client";

import { Archive, Lock, Trash2, Trash, AlertCircle, CheckCircle, Copy } from "lucide-react";
import SwipeToast from "@/frontend/components/reactbits/SwipeToast/SwipeToast";
import { useThemeTokens } from "@/frontend/lib/useThemeTokens";

export type ToastType = "vault" | "bin" | "deleted" | "error" | "success" | "duplicate" | "archive";

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

interface ToastProps {
  toasts: ToastMessage[];
  onRemove: (id: number) => void;
}

export const ICONS: Record<ToastType, React.ReactNode> = {
  vault:     <Lock size={15} className="text-amber-400 shrink-0" />,
  bin:       <Trash2 size={15} className="text-red-400 shrink-0" />,
  deleted:   <Trash size={15} className="text-red-500 shrink-0" />,
  error:     <AlertCircle size={15} className="text-red-400 shrink-0" />,
  success:   <CheckCircle size={15} className="text-green-400 shrink-0" />,
  duplicate: <Copy size={15} className="text-blue-400 shrink-0" />,
  archive:   <Archive size={15} className="text-amber-400 shrink-0" />,
};

/** Fuse colour per toast type — matches the accent of the icon. */
export const FUSE: Record<ToastType, string> = {
  vault:     "#f59e0b",
  bin:       "#ef4444",
  deleted:   "#dc2626",
  error:     "#ef4444",
  success:   "#22c55e",
  duplicate: "#3b82f6",
  archive:   "#f59e0b",
};

/** How long the fuse burns before the toast dismisses itself. */
export const DURATION: Record<ToastType, number> = {
  vault: 3500, bin: 3500, deleted: 4000,
  error: 6000, success: 3000, duplicate: 3000, archive: 5000,
};

/**
 * Presentational toast stack. One fixed stack for the whole app — the
 * ToastProvider owns the state, this only paints it.
 */
export default function Toast({ toasts, onRemove }: ToastProps) {
  const tokens = useThemeTokens();

  return (
    <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <SwipeToast
            inline
            open
            title={t.message}
            description={t.description}
            icon={ICONS[t.type]}
            actionLabel={t.actionLabel}
            onAction={t.onAction}
            onClose={() => onRemove(t.id)}
            duration={t.duration ?? DURATION[t.type]}
            fuse="bottom"
            fuseColor={FUSE[t.type]}
            background={tokens.panelBg}
            color={tokens.ink}
            width={356}
            radius={12}
            pauseOnHover
          />
        </div>
      ))}
    </div>
  );
}
