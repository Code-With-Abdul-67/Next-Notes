"use client";

import { useState } from "react";
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@nextui-org/react";

interface FolderDialogProps {
  isOpen: boolean;
  mode: "create" | "rename";
  initialName?: string;
  onClose: () => void;
  onSubmit: (name: string) => void | Promise<void>;
}

export default function FolderDialog({ isOpen, mode, initialName = "", onClose, onSubmit }: FolderDialogProps) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const trimmed = name.trim();
  const error = touched && !trimmed ? "Folder name is required." : null;

  const submit = async () => {
    if (!trimmed) {
      setTouched(true);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(trimmed);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      backdrop="blur"
      classNames={{
        base: "glass-panel border border-white/10 rounded-2xl bg-black/40 text-white",
        header: "border-b border-white/5 py-4",
        footer: "border-t border-white/5 py-3",
        closeButton: "hover:bg-white/5 text-white/50 hover:text-white rounded-full",
      }}
    >
      <ModalContent>
        {/* NextUI only positions the close button correctly for the render-prop form. */}
        {() => (
          <>
            <ModalHeader className="font-semibold pr-12">
              {mode === "create" ? "New Folder" : "Rename Folder"}
            </ModalHeader>

            <ModalBody className="py-6">
              <Input
                autoFocus
                label="Folder name"
                placeholder="e.g. Work"
                variant="flat"
                value={name}
                maxLength={80}
                isInvalid={!!error}
                errorMessage={error ?? undefined}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void submit();
                  }
                }}
                classNames={{
                  inputWrapper: "glass-input",
                  input: "text-white placeholder:text-white/20",
                  label: "text-white/50",
                }}
              />
            </ModalBody>

            <ModalFooter className="gap-2">
              <Button
                onPress={onClose}
                className="btn-sheen px-4 h-9 rounded-xl text-sm font-medium text-white/60 bg-white/5 border border-white/10 hover:text-white hover:bg-white/10 transition-all duration-200"
              >
                Cancel
              </Button>
              <Button
                onPress={() => void submit()}
                isDisabled={!trimmed}
                isLoading={saving}
                className="btn-sheen px-4 h-9 rounded-xl text-sm font-semibold text-white bg-primary shadow-lg shadow-black/30 hover:brightness-110 transition-all duration-200 disabled:opacity-50"
              >
                {mode === "create" ? "Create Folder" : "Save"}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
