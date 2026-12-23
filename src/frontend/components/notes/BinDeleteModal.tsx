"use client";

import { useEffect, useState } from "react";
import {
  Button,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@nextui-org/react";
import { Loader2, Trash2 } from "lucide-react";

interface BinDeleteModalProps {
  isOpen: boolean;
  mode: "note" | "bin";
  noteId?: string;
  lockedCount?: number;
  onClose: () => void;
  onConfirm: (code: string) => Promise<void>;
}

export default function BinDeleteModal({
  isOpen,
  mode,
  noteId,
  lockedCount = 0,
  onClose,
  onConfirm,
}: BinDeleteModalProps) {
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode("");
    setConfirmed(false);
    setSent(false);
    setError(null);
    setLoading(false);

    void (async () => {
      try {
        const path =
          mode === "note"
            ? `/api/notes/${noteId}/delete-request`
            : "/api/notes/empty-bin/request";
        const response = await fetch(path, { method: "POST" });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          if (!cancelled) {
            setError(
              typeof data.error === "string"
                ? data.error
                : "Could not send the deletion code."
            );
          }
          return;
        }
        if (!cancelled) setSent(true);
      } catch {
        if (!cancelled) setError("Could not send the deletion code.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, noteId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!confirmed) {
      setError("Confirm that you want to delete.");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onConfirm(code);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setLoading(false);
    }
  };

  const title = mode === "note" ? "Delete encrypted note" : "Empty recycle bin";

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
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
              <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center text-red-400">
                <Trash2 size={16} />
              </div>
              <span className="font-semibold">{title}</span>
            </ModalHeader>
            <ModalBody className="py-6">
              <p className="text-white/60 text-sm mb-2">
                {mode === "note"
                  ? "This permanently deletes the encrypted note. A code was sent to your email."
                  : lockedCount > 0
                    ? `${lockedCount} locked vault note${lockedCount === 1 ? "" : "s"} will stay in the bin. A code was sent to your email.`
                    : "This permanently deletes the plaintext notes in the bin. A code was sent to your email."}
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  type="text"
                  inputMode="numeric"
                  label="Deletion code"
                  placeholder="6 digits"
                  variant="flat"
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  classNames={{
                    inputWrapper: "glass-input",
                    input: "text-white placeholder:text-white/20",
                    label: "text-white/50",
                  }}
                />
                <Checkbox
                  isSelected={confirmed}
                  onValueChange={setConfirmed}
                  classNames={{ label: "text-white/60 text-sm" }}
                >
                  {mode === "note"
                    ? "I understand this encrypted note will be deleted."
                    : "I understand plaintext bin notes will be deleted and locked notes will stay."}
                </Checkbox>
                {!sent && !error && (
                  <p className="text-xs text-white/40">Sending the deletion code...</p>
                )}
                {error && (
                  <p className="text-xs text-red-400" role="alert">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  isDisabled={loading || !confirmed}
                  className="w-full bg-red-500 text-white font-semibold"
                  startContent={
                    loading ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />
                  }
                >
                  {mode === "note" ? "Delete note permanently" : "Empty bin permanently"}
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
