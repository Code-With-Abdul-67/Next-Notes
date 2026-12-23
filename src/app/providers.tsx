"use client";

import { NextUIProvider } from "@nextui-org/react";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "@/frontend/context/ThemeContext";
import { VaultProvider } from "@/frontend/lib/vault/context";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <VaultProvider>
        <ThemeProvider>
          <NextUIProvider className="dark text-foreground bg-transparent min-h-screen">
            {children}
          </NextUIProvider>
        </ThemeProvider>
      </VaultProvider>
    </SessionProvider>
  );
}

