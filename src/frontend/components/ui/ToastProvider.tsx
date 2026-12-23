"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import Toast from "@/frontend/components/ui/Toast";
import type { ToastMessage, ToastType } from "@/frontend/components/ui/Toast";

export interface AddToastOptions {
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

interface ToastContextValue {
  toasts: ToastMessage[];
  addToast: (type: ToastType, message: string, opts?: AddToastOptions) => void;
  removeToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(1);

  const addToast = useCallback((type: ToastType, message: string, opts?: AddToastOptions) => {
    const id = nextId.current++;
    setToasts((prev) => [...prev, { id, type, message, ...opts }]);
  }, []);

  const removeToast = useCallback((id: number) => {
    // Guard double-removal: the swipe handler and the fuse can both fire.
    setToasts((prev) => (prev.some((t) => t.id === id) ? prev.filter((t) => t.id !== id) : prev));
  }, []);

  const value = useMemo(() => ({ toasts, addToast, removeToast }), [toasts, addToast, removeToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toast toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

/**
 * App-wide toast state. Must be used inside <ToastProvider>; throwing on a
 * missing provider is deliberate — a silent no-op would hide the bug.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
