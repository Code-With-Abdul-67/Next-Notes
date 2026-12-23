"use client";

import { useState } from "react";
import { Input, Modal, ModalBody, ModalContent, ModalHeader } from "@nextui-org/react";
import { ArrowRight, Loader2, Lock } from "lucide-react";
import { useVault } from "@/frontend/lib/vault/useVault";
import Toast, { useToast } from "@/frontend/components/ui/Toast";

interface VaultUnlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: (dek: CryptoKey) => void;
}

export default function VaultUnlockModal({
  isOpen,
  onClose,
  onUnlocked,
}: VaultUnlockModalProps) {
  const { unlock, error } = useVault();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const { toasts, removeToast } = useToast();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setLocalError("Enter your vault password.");
      return;
    }
    setLocalError(null);
    setLoading(true);
    try {
      const dek = await unlock(password);
      setPassword("");
      onUnlocked(dek);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Incorrect password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Toast toasts={toasts} onRemove={removeToast} />
      <Modal
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) {
            setPassword("");
            setLocalError(null);
            onClose();
          }
        }}
        backdrop="blur"
        classNames={{
          base: "glass-panel border border-white/10 rounded-2xl bg-black/40 text-white",
          header: "border-b border-white/5 py-4",
          closeButton: "hover:bg-white/5 text-white/50 hover:text-white rounded-full",
        }}
      >
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex gap-3 items-center">
                <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-400">
                  <Lock size={16} />
                </div>
                <span className="font-semibold">Vault Password Required</span>
              </ModalHeader>
              <ModalBody className="py-6">
                <p className="text-white/60 text-sm mb-4">
                  Enter your master password to move this note to the Secret Vault.
                  The password is used locally and never sent to the server.
                </p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Input
                    type="password"
                    label="Master password"
                    placeholder="••••••••"
                    variant="flat"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoFocus
                    classNames={{
                      inputWrapper: "glass-input",
                      input: "text-white placeholder:text-white/20",
                      label: "text-white/50",
                    }}
                  />
                  {(localError || error) && (
                    <p className="text-xs text-red-400" role="alert">
                      {localError || error}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-sheen w-full h-10 rounded-xl bg-primary text-white font-semibold shadow-lg shadow-black/30 flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 disabled:opacity-50"
                  >
                    {loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                    Unlock & Move to Vault
                  </button>
                </form>
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
