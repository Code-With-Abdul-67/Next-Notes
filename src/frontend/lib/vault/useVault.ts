"use client";

import { useContext } from "react";
import { VaultContext, type VaultContextValue } from "./context";

/** Read the vault provider. Must be used inside `VaultProvider`. */
export function useVault(): VaultContextValue {
  const context = useContext(VaultContext);
  if (!context) {
    throw new Error("useVault must be used within VaultProvider");
  }
  return context;
}
