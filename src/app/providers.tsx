"use client";

import { NextUIProvider } from "@nextui-org/react";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "@/frontend/context/ThemeContext";
import { VaultProvider } from "@/frontend/lib/vault/context";
import { ToastProvider } from "@/frontend/components/ui/ToastProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <VaultProvider>
        <ThemeProvider>
          <NextUIProvider className="dark text-foreground bg-transparent min-h-screen">
            <ToastProvider>{children}</ToastProvider>
          </NextUIProvider>
        </ThemeProvider>
      </VaultProvider>
    </SessionProvider>
  );
}

