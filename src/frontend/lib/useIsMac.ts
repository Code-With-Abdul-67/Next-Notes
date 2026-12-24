"use client";

import { useSyncExternalStore } from "react";

/**
 * Detects whether the user is on macOS/iOS at runtime. The server snapshot is
 * false so hydration is stable; React re-renders with the browser value after
 * hydration without a setState-in-effect.
 */
function subscribe() {
  return () => {};
}

function getSnapshot(): boolean {
  if (typeof navigator === "undefined") return false;

  if ("userAgentData" in navigator && navigator.userAgentData) {
    return (navigator.userAgentData as { platform?: string }).platform === "macOS";
  }

  return /Mac|iPhone|iPad|iPod/.test(navigator.platform);
}

function getServerSnapshot(): boolean {
  return false;
}

export function useIsMac(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

