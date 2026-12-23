"use client";

import { useState } from "react";
import { Card, CardBody, CardHeader, Input } from "@nextui-org/react";
import { ArrowLeft, ArrowRight, KeyRound, Loader2, Lock, ShieldCheck } from "lucide-react";
import { validatePasswordStrength } from "@/frontend/lib/crypto/keys";
import { useVault } from "@/frontend/lib/vault/useVault";
import Toast, { useToast } from "@/frontend/components/ui/Toast";

interface VaultLockProps {
  onRecoveryKey: (key: string) => void;
}

type Mode = "unlock" | "setup" | "recovery";

export default function VaultLock({ onRecoveryKey }: VaultLockProps) {
  const { metadata, state, setup, unlock, recover, error, migrationMode } = useVault();
  const { toasts, addToast, removeToast } = useToast();
  const [mode, setMode] = useState<Mode>(metadata ? "unlock" : "setup");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isSetup = mode === "setup";
  const isRecovery = mode === "recovery";

  if (isSetup && migrationMode) {
    return (
      <div className="flex justify-center items-center py-12 px-4">
        <Card className="glass-panel w-full max-w-md border border-white/10 rounded-2xl p-6 bg-black/40">
          <CardHeader className="flex flex-col items-center text-center pb-2 gap-2">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mb-2">
              <Lock size={32} />
            </div>
            <h2 className="text-xl font-bold text-white">Vault setup paused</h2>
            <p className="text-sm text-white/50 leading-relaxed">
              New vault setup is temporarily disabled while the legacy vault data is migrated.
              Try again shortly.
            </p>
          </CardHeader>
          <CardBody />
        </Card>
      </div>
    );
  }

  const handleSetup = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validatePasswordStrength(password);
    if (!check.ok) {
      setLocalError(check.reason);
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }
    setLocalError(null);
    setLoading(true);
    try {
      const result = await setup(password);
      setPassword("");
      setConfirmPassword("");
      onRecoveryKey(result.recoveryKey);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not create the vault.");
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setLocalError("Enter your master password.");
      return;
    }
    setLocalError(null);
    setLoading(true);
    try {
      await unlock(password);
      setPassword("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Incorrect password.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async () => {
    setLocalError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/vault/recover-request", { method: "POST" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Could not send the recovery code.");
      }
      setCodeSent(true);
      addToast("vault", "Recovery code sent to your email.");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not send the recovery code.");
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validatePasswordStrength(password);
    if (!check.ok) {
      setLocalError(check.reason);
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setLocalError("Enter the 6-digit code from your email.");
      return;
    }
    setLocalError(null);
    setLoading(true);
    try {
      const result = await recover(recoveryKey.trim(), password, code);
      setPassword("");
      setConfirmPassword("");
      setCode("");
      if (!result.notificationSent) {
        addToast("error", "Recovery succeeded, but the security email could not be sent.");
      }
      onRecoveryKey(result.recoveryKey);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Could not recover the vault.");
    } finally {
      setLoading(false);
    }
  };

  const title = isSetup ? "Create Secret Vault" : isRecovery ? "Recover Secret Vault" : "Secret Vault";
  const description = isSetup
    ? "Create a master password. It never leaves this browser."
    : isRecovery
      ? "Use your recovery key and the code from your email."
      : "Unlock your encrypted notes. The key stays in this tab.";

  return (
    <>
      <Toast toasts={toasts} onRemove={removeToast} />
      <div className="flex justify-center items-center py-12 px-4">
        <Card className="glass-panel w-full max-w-md border border-white/10 rounded-2xl p-6 bg-black/40">
          <CardHeader className="flex flex-col gap-2 items-center text-center pb-2">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-purple-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-2 shadow-lg shadow-amber-500/5">
              {isRecovery ? <KeyRound size={32} /> : <Lock size={32} />}
            </div>
            <h2 className="text-xl font-bold text-white">{title}</h2>
            <p className="text-sm text-white/50">{description}</p>
          </CardHeader>

          <CardBody className="py-4">
            {isRecovery ? (
              <form onSubmit={handleRecover} className="space-y-4">
                <Input
                  type="text"
                  label="Recovery key"
                  placeholder="Paste the key you saved"
                  variant="flat"
                  value={recoveryKey}
                  onChange={(event) => setRecoveryKey(event.target.value)}
                  classNames={{
                    inputWrapper: "glass-input text-white",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                <Input
                  type="password"
                  label="New master password"
                  placeholder="At least 12 characters"
                  variant="flat"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  classNames={{
                    inputWrapper: "glass-input text-white",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                <Input
                  type="password"
                  label="Confirm new password"
                  placeholder="Repeat the new password"
                  variant="flat"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  classNames={{
                    inputWrapper: "glass-input text-white",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                {codeSent ? (
                  <Input
                    type="text"
                    inputMode="numeric"
                    label="Email code"
                    placeholder="6 digits"
                    variant="flat"
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    classNames={{
                      inputWrapper: "glass-input text-white",
                      input: "text-white placeholder:text-white/20",
                      label: "text-white/50",
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handleSendCode}
                    disabled={loading}
                    className="w-full h-10 rounded-xl bg-white/5 border border-white/10 text-white/70 text-sm font-semibold hover:bg-white/10 transition-colors disabled:opacity-50"
                  >
                    Send recovery code to my email
                  </button>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-sheen w-full h-10 rounded-xl bg-primary text-white font-semibold shadow-lg shadow-black/30 flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 disabled:opacity-50"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                  Recover vault
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("unlock"); setLocalError(null); }}
                  className="w-full flex items-center justify-center gap-1.5 text-xs text-white/50 hover:text-white/80 transition-colors"
                >
                  <ArrowLeft size={12} /> Back to unlock
                </button>
              </form>
            ) : (
              <form onSubmit={isSetup ? handleSetup : handleUnlock} className="space-y-4">
                <Input
                  type="password"
                  label="Master password"
                  placeholder={isSetup ? "At least 12 characters" : "Your master password"}
                  variant="flat"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  classNames={{
                    inputWrapper: "glass-input text-white",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                {isSetup && (
                  <Input
                    type="password"
                    label="Confirm master password"
                    placeholder="Repeat the password"
                    variant="flat"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    classNames={{
                      inputWrapper: "glass-input text-white",
                      input: "text-white placeholder:text-white/20",
                      label: "text-white/50",
                    }}
                  />
                )}
                <button
                  type="submit"
                  disabled={loading || state === "unlocking"}
                  className="btn-sheen w-full h-10 rounded-xl bg-primary text-white font-semibold shadow-lg shadow-black/30 flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 disabled:opacity-50"
                >
                  {loading || state === "unlocking" ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <ArrowRight size={16} />
                  )}
                  {isSetup ? "Create vault" : state === "unlocking" ? "Deriving key..." : "Unlock vault"}
                </button>
                {!isSetup && (
                  <button
                    type="button"
                    onClick={() => { setMode("recovery"); setLocalError(null); }}
                    className="w-full flex items-center justify-center gap-1.5 text-xs text-white/50 hover:text-white/80 transition-colors"
                  >
                    <KeyRound size={12} /> Forgot password? Use your recovery key
                  </button>
                )}
              </form>
            )}

            {(localError || error) && (
              <p className="mt-4 text-xs text-red-400 text-center" role="alert">
                {localError || error}
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
