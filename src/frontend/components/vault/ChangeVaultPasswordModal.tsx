"use client";

import { useState } from "react";
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@nextui-org/react";
import { KeyRound, Loader2 } from "lucide-react";
import { validatePasswordStrength } from "@/frontend/lib/crypto/keys";
import { useVault } from "@/frontend/lib/vault/useVault";

interface ChangeVaultPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChanged: (notificationSent: boolean) => void;
}

export default function ChangeVaultPasswordModal({
  isOpen,
  onClose,
  onChanged,
}: ChangeVaultPasswordModalProps) {
  const { changePassword } = useVault();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validatePasswordStrength(newPassword);
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await changePassword(oldPassword, newPassword);
      reset();
      onChanged(result.notificationSent);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          reset();
          onClose();
        }
      }}
      backdrop="blur"
      classNames={{
        base: "glass-panel border border-white/10 rounded-2xl bg-black/40 text-white",
        header: "border-b border-white/5 py-4",
      }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex gap-3 items-center">
              <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center text-amber-400">
                <KeyRound size={16} />
              </div>
              <span className="font-semibold">Change vault password</span>
            </ModalHeader>
            <ModalBody className="py-6">
              <p className="text-white/60 text-sm mb-2">
                The new password re-wraps the same vault key. The old password keeps
                working for 7 days so a mistake is reversible.
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  type="password"
                  label="Current password"
                  placeholder="••••••••"
                  variant="flat"
                  value={oldPassword}
                  onChange={(event) => setOldPassword(event.target.value)}
                  classNames={{
                    inputWrapper: "glass-input",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                <Input
                  type="password"
                  label="New password"
                  placeholder="At least 12 characters"
                  variant="flat"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  classNames={{
                    inputWrapper: "glass-input",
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
                    inputWrapper: "glass-input",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                {error && (
                  <p className="text-xs text-red-400" role="alert">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  isDisabled={loading}
                  className="w-full bg-primary text-white font-semibold"
                  startContent={loading ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
                >
                  Change password
                </Button>
              </form>
            </ModalBody>
            <ModalFooter />
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
