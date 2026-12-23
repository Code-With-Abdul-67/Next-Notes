"use client";

import { useState, useEffect } from "react";
import { Input, Card, CardBody, CardHeader } from "@nextui-org/react";
import { KeyRound, Loader2, ShieldCheck, ArrowLeft } from "lucide-react";

import { useToast } from "@/frontend/components/ui/ToastProvider";
import CodeSlots from "@/frontend/components/reactbits/CodeSlots/CodeSlots";
import type { CodeSlotsStatus } from "@/frontend/components/reactbits/CodeSlots/CodeSlots";
import { useThemeTokens } from "@/frontend/lib/useThemeTokens";

interface VaultResetProps {
  onCancel: () => void;
  onResetSuccess: () => void;
}

export default function VaultReset({ onCancel, onResetSuccess }: VaultResetProps) {
  const tokens = useThemeTokens();
  const [step, setStep] = useState<"code" | "password">("code");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [timeLeft, setTimeLeft] = useState(300);
  const [isExpired, setIsExpired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [slotStatus, setSlotStatus] = useState<CodeSlotsStatus>("idle");
  const [verifiedCode, setVerifiedCode] = useState("");
  const { addToast } = useToast();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (timeLeft <= 0) { setIsExpired(true); return; }
    const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft]);

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  /**
   * Runs when all six digits are in. reset-verify only checks the code; the
   * code is consumed later by reset-confirm, inside its own transaction.
   */
  const handleVerifyCode = async (fullCode: string) => {
    if (isExpired) {
      addToast("error", "The code has expired. Go back and request a new one.");
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch("/api/vault/reset-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: fullCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSlotStatus("error");
        addToast("error", data.error || "Incorrect verification code.");
        return;
      }
      setSlotStatus("success");
      setVerifiedCode(fullCode);
      setTimeout(() => setStep("password"), 700);
    } catch {
      setSlotStatus("error");
      addToast("error", "Something went wrong. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 4) { addToast("error", "New password must be at least 4 characters long."); return; }
    if (newPassword !== confirmPassword) { addToast("error", "Passwords do not match."); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/vault/reset-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: verifiedCode, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) { addToast("error", data.error || "Failed to reset vault password."); }
      else { onResetSuccess(); }
    } catch { addToast("error", "Something went wrong. Please try again."); }
    finally { setLoading(false); }
  };

  const timerPercentage = (timeLeft / 300) * 100;
  const timerColor = timeLeft > 120 ? "#4F46E5" : timeLeft > 60 ? "#B45309" : "#B91C1C";

  return (
    <>
      <div className="flex justify-center items-center py-12 px-4">
        <Card className="glass-panel w-full max-w-md border border-white/10 rounded-2xl p-6 bg-black/40">
          <CardHeader className="flex flex-col items-center text-center pb-2 gap-2">
            <button
              onClick={onCancel}
              className="self-start flex items-center gap-1.5 text-white/40 hover:text-white/80 text-xs font-medium transition-colors mb-2"
            >
              <ArrowLeft size={14} />
              <span>Back to Vault</span>
            </button>

            <div className="w-16 h-16 rounded-2xl bg-accent-soft border border-accent/30 flex items-center justify-center text-accent mb-2">
              <KeyRound size={32} />
            </div>

            <h2 className="text-xl font-bold text-white">
              {step === "code" ? "Check Your Email" : "Create New Password"}
            </h2>
            <p className="text-sm text-white/50 leading-relaxed">
              {step === "code"
                ? "A 6-digit code was sent to your registered email. It expires in 5 minutes."
                : "Enter and confirm your new vault master password."}
            </p>
            {step === "password" && (
              <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2.5 text-left mt-1">
                <span className="text-amber-400 text-base leading-none mt-0.5">⚠️</span>
                <p className="text-xs text-amber-300/80 leading-relaxed">
                  <strong className="text-amber-300">All vault notes will be permanently deleted.</strong> Because notes are encrypted with your old password, they cannot be recovered after a reset. This cannot be undone.
                </p>
              </div>
            )}
          </CardHeader>

          <CardBody className="py-4">
            {step === "code" ? (
              <div className="space-y-6">
                {/* Timer */}
                <div className="flex flex-col items-center gap-3">
                  <div className="relative flex items-center justify-center w-20 h-20">
                    <svg className="absolute inset-0 rotate-[-90deg]" viewBox="0 0 80 80">
                      <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
                      <circle
                        cx="40" cy="40" r="34" fill="none"
                        stroke={timerColor} strokeWidth="6" strokeLinecap="round"
                        strokeDasharray={`${2 * Math.PI * 34}`}
                        strokeDashoffset={`${2 * Math.PI * 34 * (1 - timerPercentage / 100)}`}
                        style={{ transition: "stroke-dashoffset 1s linear, stroke 0.5s ease" }}
                      />
                    </svg>
                    <span style={{ color: timerColor }} className="text-sm font-bold tabular-nums z-10 transition-colors duration-500">
                      {formatTime(timeLeft)}
                    </span>
                  </div>
                  {isExpired && (
                    <p className="text-xs text-red-400 font-medium">Code expired. Go back and try again.</p>
                  )}
                </div>

                {/* Six-digit code */}
                <div className="flex justify-center">
                  <CodeSlots
                    length={6}
                    autoFocus
                    status={isExpired ? "error" : slotStatus}
                    disabled={isExpired || verifying}
                    onChange={() => { if (slotStatus !== "idle") setSlotStatus("idle"); }}
                    onComplete={(code) => { void handleVerifyCode(code); }}
                    accentColor={tokens.accent}
                    inkColor={tokens.ink}
                    slotColor="#141821"
                    digitColor="#ffffff"
                    dangerColor="#ff8585"
                    slotSize={44}
                    gap={8}
                    radius={12}
                    ariaLabel="Vault reset code"
                  />
                </div>

                <p className="text-center text-[11px] text-white/30 flex items-center justify-center gap-1.5">
                  {verifying ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                  {isExpired ? "Code expired — go back and request a new one." : "The code is checked as soon as all six digits are in."}
                </p>
              </div>
            ) : (
              <form onSubmit={handlePasswordReset} className="space-y-4">
                <Input
                  type="password"
                  label="New Master Password"
                  placeholder="Min. 4 characters"
                  variant="flat"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  classNames={{
                    inputWrapper: "glass-input",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                <Input
                  type="password"
                  label="Confirm New Password"
                  placeholder="••••••••"
                  variant="flat"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  classNames={{
                    inputWrapper: "glass-input",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-sheen w-full h-10 rounded-xl bg-primary text-white font-semibold shadow-lg shadow-black/30 flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 hover:shadow-black/40 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                  Reset Vault Password
                </button>
              </form>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
