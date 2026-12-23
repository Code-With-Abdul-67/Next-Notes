"use client";

import { useState } from "react";
import { Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@nextui-org/react";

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
        closeButton: "hover:bg-white/5 text-white/50 hover:text-white rounded-full",
      }}
    >
      <ModalContent>
        <ModalHeader className="font-semibold">
          {mode === "create" ? "New Folder" : "Rename Folder"}
        </ModalHeader>
        <ModalBody className="py-5">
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
            onBlur={() => setTouched(true)}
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
        <ModalFooter className="border-t border-white/5">
          <button
            type="button"
            onClick={onClose}
            className="px-3 h-9 rounded-xl text-xs font-semibold text-white/60 hover:text-white hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={saving}
            className="px-4 h-9 rounded-xl text-xs font-semibold bg-accent text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {mode === "create" ? "Create folder" : "Save"}
          </button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
