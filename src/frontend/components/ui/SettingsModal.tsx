"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Tabs,
  Tab,
} from "@nextui-org/react";
import {
  User as UserIcon,
  Trash2,
  Sparkles,
  Check,
  RotateCcw,
  Sliders,
  Mail,
  Lock,
  Flame,
  CheckCircle2,
  Bot,
  KeyRound,
  Plus,
  RefreshCw,
} from "lucide-react";
import { NITRO_THEMES, useNitroTheme } from "@/frontend/context/ThemeContext";
import { motion } from "framer-motion";
import {
  NORA_MAX_IMPORT_KEYS,
  NORA_MAX_KEY_POOL,
  addApiKey,
  getImportedKeys,
  getKeyPool,
  getKeyStatus,
  getKeyStatusError,
  checkAllKeyStatuses,
  remainingSlots,
  removeApiKey,
  subscribeKeys,
  KeyStatusDot,
  type KeyStatus,
} from "@/frontend/lib/nora";
import KeyReveal from "@/frontend/components/reactbits/KeyReveal/KeyReveal";
import ActivityRibbon from "@/frontend/components/reactbits/ActivityRibbon/ActivityRibbon";
import { useThemeTokens } from "@/frontend/lib/useThemeTokens";
import { useToast } from "@/frontend/components/ui/ToastProvider";
import { getUsageSeries, getUsageByKey, subscribeUsage, type UsageRange } from "@/frontend/lib/noraUsage";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: {
    name?: string | null;
    email?: string | null;
  };
  hasVaultPassword: boolean;
  onDeleteVault: () => void;
  onDeleteAccount?: () => void;
  onUpdateUserName?: (name: string) => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  user,
  hasVaultPassword,
  onDeleteVault,
  onDeleteAccount,
  onUpdateUserName,
}: SettingsModalProps) {
  const { currentTheme, themeSettings, setTheme, resetToDefault, saveToServer } =
    useNitroTheme();

  const [activeTab, setActiveTab] = useState<string>("appearance");
  const [displayName, setDisplayName] = useState(user.name || "");
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameSavedSuccess, setNameSavedSuccess] = useState(false);

  // Nora AI — SenseNova key pool
  const [importedKeys, setImportedKeys] = useState<string[]>([]);
  const [keyInput, setKeyInput] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keyAdded, setKeyAdded] = useState(false);
  const [keyStatuses, setKeyStatuses] = useState<KeyStatus[]>([]);
  const [checkingKeys, setCheckingKeys] = useState(false);

  // Nora usage — read once on mount, then on every recorded sample.
  const tokens = useThemeTokens();
  const { addToast } = useToast();
  const [usageRange, setUsageRange] = useState<UsageRange>("14d");
  const [usageSeries, setUsageSeries] = useState<{ label: string; value: number }[]>([]);
  const [usageByKey, setUsageByKey] = useState<{ keyIndex: number; tokens: number; requests: number }[]>([]);

  useEffect(() => {
    const syncUsage = () => {
      setUsageSeries(getUsageSeries(usageRange));
      setUsageByKey(getUsageByKey());
    };
    syncUsage();
    return subscribeUsage(syncUsage);
  }, [usageRange]);

  const usageTotal = useMemo(() => usageSeries.reduce((sum, p) => sum + p.value, 0), [usageSeries]);

  useEffect(() => {
    const sync = () => {
      setImportedKeys(getImportedKeys());
      setKeyStatuses(getKeyPool().keys.map((k) => getKeyStatus(k)));
    };
    sync();
    return subscribeKeys(sync);
  }, []);

  const remaining = remainingSlots();
  const poolPct = Math.max(0, Math.min(100, (remaining / NORA_MAX_KEY_POOL) * 100));

  const handleAddKey = () => {
    setKeyError(null);
    const res = addApiKey(keyInput);
    if (!res.ok) {
      setKeyError(res.error || "Failed to add key.");
      return;
    }
    setKeyInput("");
    setKeyAdded(true);
    setTimeout(() => setKeyAdded(false), 2000);
  };

  const handleRemoveKey = (index: number) => {
    removeApiKey(index);
    setKeyError(null);
  };

  const handleCheckKeys = async () => {
    setCheckingKeys(true);
    try {
      await checkAllKeyStatuses();
    } finally {
      setCheckingKeys(false);
      setKeyStatuses(getKeyPool().keys.map((k) => getKeyStatus(k)));
    }
  };

  const initials = (displayName || user.name || "U")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleSaveName = async () => {
    if (!displayName.trim()) return;
    setIsSavingName(true);
    try {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: displayName }),
      });
      if (res.ok) {
        setNameSavedSuccess(true);
        if (onUpdateUserName) onUpdateUserName(displayName);
        setTimeout(() => setNameSavedSuccess(false), 2500);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSavingName(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        saveToServer();
        onClose();
      }}
      size="2xl"
      scrollBehavior="inside"
      backdrop="blur"
      classNames={{
        base: "bg-[#0e1016] border border-white/[0.07] text-white max-h-[85vh] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.03)]",
        header: "border-b border-white/[0.05] py-3 px-5",
        body: "py-3 px-5",
        footer: "border-t border-white/[0.05] py-3 px-5",
        closeButton: "hover:bg-white/8 text-white/50 hover:text-white active:scale-95 transition-all top-3 right-3",
      }}
    >
      <ModalContent>
        {() => (
          <>
            {/* ── Header ─────────────────────────────────────────── */}
            <ModalHeader className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center shrink-0">
                <Sliders size={14} className="text-white" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold tracking-tight">App Settings</span>
                <span className="text-[11px] text-white/40 font-normal leading-none mt-0.5">
                  Themes · Profile · Security
                </span>
              </div>
            </ModalHeader>

            {/* ── Body ───────────────────────────────────────────── */}
            <ModalBody className="space-y-4">
              <Tabs
                selectedKey={activeTab}
                onSelectionChange={(k) => setActiveTab(k as string)}
                variant="light"
                aria-label="Settings navigation"
                classNames={{
                  tabList: "bg-white/[0.03] p-0.5 rounded-xl border border-white/[0.07] w-full gap-1",
                  cursor: "bg-accent rounded-[10px]",
                  tab: "h-8 text-xs font-semibold text-white/50 data-[selected=true]:text-white transition-all px-4",
                }}
              >
                {/* ── TAB 1: THEME STYLING ──────────────────────── */}
                <Tab
                  key="appearance"
                  title={
                    <div className="flex items-center gap-1.5">
                      <Sparkles size={13} className="text-amber-400" />
                      <span>Theme Styling</span>
                    </div>
                  }
                >
                  <div className="pt-3 space-y-4">

                    {/* Banner */}
                    <div className="relative overflow-hidden rounded-xl px-4 py-3 border border-accent/15 bg-accent-soft">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider rounded-md bg-accent text-white">
                            <Flame size={10} /> Custom Theme
                          </span>
                          <p className="text-[11px] text-white/50 truncate">
                            Vibrant gradients, glowing glass surfaces, dark palettes.
                          </p>
                        </div>
                        <button
                          onClick={resetToDefault}
                          className="shrink-0 flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[11px] font-medium text-white/50 bg-white/5 border border-white/10 hover:text-white hover:bg-white/10 transition-all"
                        >
                          <RotateCcw size={11} />
                          Reset
                        </button>
                      </div>
                    </div>

                    {/* Theme grid */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white/35">
                          Themes ({NITRO_THEMES.length})
                        </span>
                        <span className="text-[10px] text-white/30 font-mono">
                          Active: <span className="text-accent font-semibold">{currentTheme.name}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {NITRO_THEMES.map((theme) => {
                          const isSelected =
                            themeSettings.activeThemeId === theme.id && !themeSettings.isCustom;
                          return (
                            <motion.button
                              key={theme.id}
                              whileHover={{ scale: 1.03 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() => setTheme(theme.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all ${
                                isSelected
                                  ? "border-accent/50 bg-accent-soft text-white ring-1 ring-accent/15"
                                  : "border-white/[0.07] bg-white/[0.02] text-white/50 hover:bg-white/[0.06] hover:text-white/80 hover:border-white/15"
                              }`}
                            >
                              <div className="flex items-center gap-0.5">
                                {theme.previewColors.map((color, i) => (
                                  <span
                                    key={i}
                                    className="w-2 h-2 rounded-full border border-black/20"
                                    style={{ backgroundColor: color }}
                                  />
                                ))}
                              </div>
                              <span>{theme.name}</span>
                              {isSelected && <Check size={10} strokeWidth={3} className="text-accent" />}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </Tab>

                {/* ── TAB 2: MY ACCOUNT ─────────────────────────── */}
                <Tab
                  key="account"
                  title={
                    <div className="flex items-center gap-1.5">
                      <UserIcon size={13} />
                      <span>My Account</span>
                    </div>
                  }
                >
                  <div className="pt-3 space-y-4">

                    {/* Profile row */}
                    <div className="flex items-center gap-4 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                      {/* Avatar */}
                      <div className="w-11 h-11 rounded-xl bg-accent border border-white/10 flex items-center justify-center text-sm font-black text-white shrink-0">
                        {initials}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {displayName || user.name || "User"}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Mail size={11} className="text-white/30 shrink-0" />
                          <span className="text-[11px] text-white/45 font-mono truncate">
                            {user.email || "No email"}
                          </span>
                          <span className="shrink-0 px-1.5 py-0.5 text-[9px] font-bold rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/25">
                            Active
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Name editor */}
                    <div className="flex items-end gap-2">
                      <Input
                        label="Display Name"
                        labelPlacement="outside"
                        placeholder="Your name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleSaveName()}
                        classNames={{
                          label: "text-[11px] font-semibold text-white/50 mb-1",
                          inputWrapper: "bg-white/[0.03] border border-white/[0.08] rounded-xl h-9 hover:bg-white/[0.05] transition-colors",
                          input: "text-sm text-white placeholder:text-white/25",
                        }}
                      />
                      <Button
                        size="sm"
                        onPress={handleSaveName}
                        isLoading={isSavingName}
                        className="h-9 shrink-0 bg-accent hover:opacity-90 text-white font-semibold rounded-xl text-xs px-4 mb-[1px]"
                      >
                        {nameSavedSuccess ? (
                          <span className="flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 size={13} /> Saved
                          </span>
                        ) : (
                          "Save"
                        )}
                      </Button>
                    </div>

                    {/* Security section */}
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                        Security
                      </p>

                      {/* Vault row */}
                      <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-amber-500/[0.03] border border-amber-500/12">
                        <div className="flex items-center gap-2 min-w-0">
                          <Lock size={13} className="text-amber-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-amber-300/90">Secret Vault</p>
                            <p className="text-[11px] text-white/40 truncate">
                              {hasVaultPassword
                                ? "Master password set — delete to wipe vault"
                                : "No vault password configured"}
                            </p>
                          </div>
                        </div>
                        {hasVaultPassword ? (
                          <button
                            onClick={() => { onClose(); onDeleteVault(); }}
                            className="shrink-0 px-2.5 h-7 rounded-lg text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 transition-all"
                          >
                            Delete
                          </button>
                        ) : (
                          <span className="text-[11px] text-white/25 italic">Inactive</span>
                        )}
                      </div>

                      {/* Delete account row */}
                      {onDeleteAccount && (
                        <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-red-500/[0.03] border border-red-500/12">
                          <div className="flex items-center gap-2 min-w-0">
                            <Trash2 size={13} className="text-red-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-red-300/90">Delete Account</p>
                              <p className="text-[11px] text-white/40 truncate">
                                Permanently remove account, notes & vault
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => { onClose(); onDeleteAccount(); }}
                            className="shrink-0 px-2.5 h-7 rounded-lg text-[11px] font-semibold text-red-300 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-all"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </Tab>

                {/* ── TAB 3: NORA AI (GEMINI KEYS) ─────────────── */}
                <Tab
                  key="nora"
                  title={
                    <div className="flex items-center gap-1.5">
                      <Bot size={13} className="text-accent" />
                      <span>Nora AI</span>
                    </div>
                  }
                >
                  <div className="pt-3 space-y-4">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-accent-soft border border-accent/25 flex items-center justify-center text-accent shrink-0">
                          <Bot size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white">Nora AI Agent</p>
                          <p className="text-[11px] text-white/45 truncate">
                            SenseNova API keys · {NORA_MAX_KEY_POOL}-key pool · if/else ladder
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Progress bar — the limit left for the API keys */}
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-white/45 flex items-center gap-1.5">
                          <KeyRound size={12} className="text-accent" />
                          Keys remaining in pool
                        </span>
                        <span className="text-[11px] font-semibold text-accent font-mono">
                          {remaining} / {NORA_MAX_KEY_POOL}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/5 border border-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent transition-all duration-500"
                          style={{ width: `${poolPct}%` }}
                        />
                      </div>

                      {/* Per-key health — green / yellow / red from Google */}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-white/45 flex items-center gap-1.5">
                          Key health (checked against Google)
                        </span>
                        <button
                          onClick={handleCheckKeys}
                          disabled={checkingKeys}
                          className="flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium text-white/60 bg-white/5 border border-white/10 hover:text-white hover:bg-white/10 transition-all disabled:opacity-50"
                        >
                          <RefreshCw size={11} className={checkingKeys ? "animate-spin" : ""} />
                          {checkingKeys ? "Checking…" : "Check keys"}
                        </button>
                      </div>
                      <div className="flex gap-1">
                        {getKeyPool().keys.map((k, i) => {
                          const st = keyStatuses[i] || getKeyStatus(k);
                          const color =
                            !k
                              ? "bg-white/[0.06]"
                              : st === "green"
                              ? "bg-emerald-400"
                              : st === "yellow"
                              ? "bg-amber-400"
                              : st === "red"
                              ? "bg-red-500"
                              : "bg-white/20";
                          return (
                            <div
                              key={i}
                              title={`slot ${i + 1}: ${k ? st : "empty"}`}
                              className={`flex-1 h-2.5 rounded-full ${color} transition-colors duration-500`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2.5 text-[10px] text-white/40">
                        <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> ok</span>
                        <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> warn</span>
                        <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-red-500" /> exhausted</span>
                      </div>

                      <p className="text-[10px] text-white/35 leading-relaxed">
                        Keys are consumed one after another through an if/else ladder — when a
                        key hits its limit (429), Nora falls through to the next one automatically.
                      </p>
                    </div>

                    {/* Add your own key — the featured, secure way */}
                    <div className="rounded-2xl border border-accent bg-accent-soft p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Lock size={15} className="text-accent" />
                        <h4 className="text-sm font-bold text-white">Add your own API key</h4>
                      </div>
                      <p className="text-[12px] text-white/60 leading-relaxed">
                        Your key is <span className="text-white/90 font-semibold">yours alone</span>. It is
                        stored <span className="text-white/90 font-semibold">only in your browser</span>{" "}
                        (localStorage), never written to a file, never uploaded to our server for storage,
                        and never shared. When you ask Nora, the app sends it once, securely, through its
                        own server to SenseNova — and nothing is logged or kept.
                      </p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                        SenseNova keys added ({importedKeys.length}/{NORA_MAX_IMPORT_KEYS})
                      </p>
                      <div className="flex items-center gap-2">
                        <Input
                          type="password"
                          placeholder="Paste SenseNova API key (sk-…)"
                          value={keyInput}
                          onChange={(e) => { setKeyInput(e.target.value); setKeyError(null); }}
                          onKeyDown={(e) => e.key === "Enter" && handleAddKey()}
                          isDisabled={importedKeys.length >= NORA_MAX_IMPORT_KEYS}
                          classNames={{
                            inputWrapper: "bg-white/[0.03] border border-white/[0.08] rounded-xl h-10 hover:bg-white/[0.05] transition-colors",
                            input: "text-sm text-white placeholder:text-white/25 font-mono",
                          }}
                        />
                        <Button
                          size="sm"
                          onPress={handleAddKey}
                          isLoading={false}
                          isDisabled={importedKeys.length >= NORA_MAX_IMPORT_KEYS || !keyInput.trim()}
                          className="h-10 shrink-0 bg-accent text-white font-semibold rounded-xl text-xs px-4 shadow-md"
                        >
                          <span className="flex items-center gap-1">
                            <Plus size={13} />
                            {keyAdded ? "Added" : "Add"}
                          </span>
                        </Button>
                      </div>
                      {keyError && (
                        <p className="text-[11px] text-red-400">{keyError}</p>
                      )}
                      {importedKeys.length >= NORA_MAX_IMPORT_KEYS && (
                        <p className="text-[11px] text-amber-300/80">
                          Import limit reached ({NORA_MAX_IMPORT_KEYS} keys). Remove one to add another.
                        </p>
                      )}
                    </div>

                    {/* Nora usage */}
                    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 space-y-2">
                      {usageTotal === 0 ? (
                        <p className="text-[11px] text-white/35">No Nora usage yet — ask something in Nora AI.</p>
                      ) : (
                        <>
                          <ActivityRibbon
                            data={usageSeries}
                            label="Nora usage"
                            unit="tokens"
                            color={tokens.accent}
                            width={340}
                            height={110}
                            showGrid
                            showDelta
                            showRange
                            rounded
                          />
                          {usageByKey.length > 0 && (
                            <div className="space-y-0.5 pt-1">
                              {usageByKey.map((k) => (
                                <p key={k.keyIndex} className="text-[10px] text-white/40 font-mono">
                                  Key {k.keyIndex + 1} · {k.tokens.toLocaleString()} tokens · {k.requests}{" "}
                                  {k.requests === 1 ? "request" : "requests"}
                                </p>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                      <p className="text-[10px] text-white/30">
                        Keys live only in this browser&apos;s localStorage.
                      </p>
                    </div>

                    {/* Imported keys list */}
                    {importedKeys.length > 0 ? (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                          Your imported keys
                        </p>
                        {importedKeys.map((key, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-accent-soft border border-accent"
                          >
                            <KeyRound size={12} className="text-accent shrink-0" />
                            <KeyStatusDot status={getKeyStatus(key)} />
                            <KeyReveal
                              value={key}
                              label={`SenseNova key ${i + 1}`}
                              mode="toggle"
                              hideAfter={8000}
                              prefix={4}
                              suffix={4}
                              width={300}
                              background="#0e1016"
                              color={tokens.ink}
                              accent={tokens.accent}
                              copyable
                              onCopy={() => addToast("success", "API key copied")}
                              onCopyError={() => addToast("error", "Clipboard blocked — select and copy manually")}
                            />
                            <span className="text-[10px] text-white/30 font-mono shrink-0">
                              slot {i + 1}
                            </span>
                            <button
                              onClick={() => handleRemoveKey(i)}
                              title="Remove key"
                              className="shrink-0 p-1 rounded-lg text-white/40 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                        {importedKeys.some((k) => getKeyStatus(k) === "red") && (
                          <p className="text-[10px] text-red-400/90 leading-relaxed pt-1">
                            {importedKeys
                              .filter((k) => getKeyStatus(k) === "red")
                              .map((k) => getKeyStatusError(k))
                              .filter(Boolean)
                              .map((e) => `⚠️ ${e}`)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/10 p-4 text-center">
                        <p className="text-[11px] text-white/35">
                          No keys added yet. Add your SenseNova key above to start chatting with Nora.
                        </p>
                      </div>
                    )}
                  </div>
                </Tab>
              </Tabs>
            </ModalBody>

            {/* ── Footer ─────────────────────────────────────────── */}
            <ModalFooter className="flex items-center justify-between">
              <span className="text-[11px] text-white/30">
                Changes apply instantly
              </span>
              <Button
                size="sm"
                onPress={() => { saveToServer(); onClose(); }}
                className="h-8 bg-accent hover:opacity-90 text-white font-semibold rounded-xl text-xs px-5"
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
