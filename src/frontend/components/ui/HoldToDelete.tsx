"use client";

import HoldButton from "@/frontend/components/reactbits/HoldButton/HoldButton";
import { useThemeTokens } from "@/frontend/lib/useThemeTokens";

interface HoldToDeleteProps {
  label: string;
  doneLabel?: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}

/**
 * Hold-to-confirm wrapper for irreversible actions. Colours and timings live
 * here so every destructive control in the app behaves identically.
 */
export default function HoldToDelete({ label, doneLabel = "Deleted", onConfirm, className, disabled }: HoldToDeleteProps) {
  const tokens = useThemeTokens();

  return (
    <HoldButton
      className={className}
      disabled={disabled}
      backgroundColor={tokens.panelBg}
      fillColor="#dc3745"
      textColor={tokens.ink}
      fillTextColor="#ffffff"
      size="sm"
      radius={10}
      fillDirection="right"
      holdTime={1200}
      releaseTime={200}
      resetAfter={0}
      wave
      glow={false}
      onHold={onConfirm}
      doneLabel={doneLabel}
    >
      {label}
    </HoldButton>
  );
}
