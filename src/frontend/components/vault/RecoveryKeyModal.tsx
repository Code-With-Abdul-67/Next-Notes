"use client";

import { useState } from "react";
import {
  Button,
  Checkbox,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@nextui-org/react";
import { Copy, Download, KeyRound, ShieldCheck } from "lucide-react";

interface RecoveryKeyModalProps {
  isOpen: boolean;
  recoveryKey: string | null;
  onDone: () => void;
}

export default function RecoveryKeyModal({
  isOpen,
  recoveryKey,
  onDone,
}: RecoveryKeyModalProps) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const key = recoveryKey ?? "";

  const copy = async () => {
    await navigator.clipboard.writeText(key);
    setCopied(true);
  };

  const download = () => {
    const blob = new Blob(
      [
        "NEXT Notes recovery key\n\n",
        key,
        "\n\nKeep this key somewhere safe. It can recover the vault if you forget the master password. Anyone with this key can open the vault.\n",
      ],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "next-notes-recovery-key.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      isOpen={isOpen && !!recoveryKey}
      isDismissable={false}
      hideCloseButton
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
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                <KeyRound size={16} />
              </div>
              <span className="font-semibold">Save your recovery key</span>
            </ModalHeader>
            <ModalBody className="py-6 space-y-4">
              <p className="text-white/60 text-sm">
                This key is shown once. It can recover your vault if you forget the
                master password. It never goes to the server.
              </p>
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 break-all font-mono text-sm text-emerald-200">
                {key}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="flat"
                  startContent={<Copy size={14} />}
                  onPress={copy}
                  className="bg-white/5 text-white/70"
                >
                  {copied ? "Copied" : "Copy"}
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  startContent={<Download size={14} />}
                  onPress={download}
                  className="bg-white/5 text-white/70"
                >
                  Download
                </Button>
              </div>
              <Checkbox
                isSelected={saved}
                onValueChange={setSaved}
                classNames={{ label: "text-white/60 text-sm" }}
              >
                I saved this key somewhere safe.
              </Checkbox>
            </ModalBody>
            <ModalFooter>
              <Button
                isDisabled={!saved}
                onPress={() => {
                  setSaved(false);
                  setCopied(false);
                  onDone();
                }}
                startContent={<ShieldCheck size={16} />}
                className="bg-primary text-white font-semibold"
              >
                Done
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
