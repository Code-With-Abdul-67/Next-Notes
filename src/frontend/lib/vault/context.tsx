"use client";

import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { deriveKekInWorker } from "@/frontend/lib/crypto/client";
import {
  AAD,
  canonicalKdf,
  createVaultMetadata,
  generateKdfParams,
  generateRecoveryKey,
  importRecoveryKey,
  rewrapDek,
  signChallenge,
  unwrapAuthPrivateKey,
  unwrapDek,
  unwrapDekWithRecoveryKey,
  validateKdfParams,
  validatePasswordStrength,
  verifyDek,
  wrapDekWithRecoveryKey,
  type KdfParams,
} from "@/frontend/lib/crypto/keys";
import { challengeMessage, endpointDigest } from "./proof";

export type VaultState =
  | "loading"
  | "none"
  | "locked"
  | "unlocking"
  | "unlocked"
  | "error";

export interface VaultStatus {
  hasVault: boolean;
  migrationMode?: boolean;
  version: number;
  status: string;
  kdf: KdfParams;
  wrappedDek: string;
  wrappedDekIv: string;
  verifierCipher: string;
  authPublicKey: string | null;
  authPrivateKeyWrapped: string | null;
  authPrivateKeyIv: string | null;
  recoveryWrappedDek: string | null;
  recoveryIv: string | null;
  previousWrappedDek: string | null;
  previousWrappedDekIv: string | null;
  wrapChangedAt: string | null;
}

export interface VaultContextValue {
  state: VaultState;
  metadata: VaultStatus | null;
  dek: CryptoKey | null;
  previousWrapWarning: boolean;
  migrationMode: boolean;
  error: string | null;
  setup(password: string): Promise<{ recoveryKey: string }>;
  unlock(password: string): Promise<CryptoKey>;
  lock(): void;
  changePassword(oldPassword: string, newPassword: string): Promise<{ notificationSent: boolean }>;
  revokePreviousWrap(): Promise<void>;
  recover(
    recoveryKey: string,
    newPassword: string,
    code: string
  ): Promise<{ recoveryKey: string; notificationSent: boolean }>;
  refresh(): Promise<void>;
  clearPreviousWrapWarning(): void;
}

export const VaultContext = createContext<VaultContextValue | null>(null);

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    return typeof data.error === "string" ? data.error : "Request failed";
  } catch {
    return "Request failed";
  }
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status: sessionStatus } = useSession();
  const userId =
    (session?.user as { id?: string } | undefined)?.id ?? null;

  const [state, setState] = useState<VaultState>("loading");
  const [metadata, setMetadata] = useState<VaultStatus | null>(null);
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [previousWrapWarning, setPreviousWrapWarning] = useState(false);
  const [migrationMode, setMigrationMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setState("none");
      setMetadata(null);
      setDek(null);
      setMigrationMode(false);
      return;
    }

    try {
      const response = await fetch("/api/vault/status", { cache: "no-store" });
      if (response.status === 401) {
        setState("none");
        return;
      }
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const data = (await response.json()) as
        | VaultStatus
        | { hasVault: false; migrationMode?: boolean };
      if (!("hasVault" in data) || !data.hasVault) {
        setMetadata(null);
        setDek(null);
        setMigrationMode(data.migrationMode === true);
        setState("none");
        return;
      }
      setMetadata(data);
      setMigrationMode(false);
      setState((current) => (current === "unlocked" ? "unlocked" : "locked"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load the vault.");
      setState("error");
    }
  }, [userId]);

  useEffect(() => {
    if (sessionStatus === "loading") return;
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(timer);
  }, [sessionStatus, refresh]);

  const setup = useCallback(
    async (password: string) => {
      if (!userId) throw new Error("Sign in first.");
      const check = validatePasswordStrength(password);
      if (!check.ok) throw new Error(check.reason);

      setError(null);
      const kdf = generateKdfParams();
      const kek = await deriveKekInWorker(password, kdf);
      const result = await createVaultMetadata(kek, userId, kdf);

      const response = await fetch("/api/vault/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.metadata),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setMetadata({
        hasVault: true,
        version: 2,
        status: "active",
        ...result.metadata,
        previousWrappedDek: null,
        previousWrappedDekIv: null,
        wrapChangedAt: null,
      });
      setDek(result.operationalDek);
      setPreviousWrapWarning(false);
      setState("unlocked");
      return { recoveryKey: result.recoveryKey };
    },
    [userId]
  );

  const unlock = useCallback(
    async (password: string) => {
      if (!userId || !metadata) throw new Error("Vault is not ready.");

      setError(null);
      setState("unlocking");
      try {
        const kdf = validateKdfParams(metadata.kdf);
        const kek = await deriveKekInWorker(password, kdf);
        const aad = AAD.vaultDek(userId, canonicalKdf(kdf));
        const verifierAad = AAD.vaultVerifier(userId);

        let nextDek: CryptoKey | null = null;
        let usedPrevious = false;

        try {
          nextDek = await unwrapDek(metadata.wrappedDek, metadata.wrappedDekIv, kek, aad);
          if (!(await verifyDek(nextDek, metadata.verifierCipher, verifierAad))) {
            nextDek = null;
          }
        } catch {
          nextDek = null;
        }

        if (
          !nextDek &&
          metadata.previousWrappedDek &&
          metadata.previousWrappedDekIv
        ) {
          try {
            nextDek = await unwrapDek(
              metadata.previousWrappedDek,
              metadata.previousWrappedDekIv,
              kek,
              aad
            );
            if (!(await verifyDek(nextDek, metadata.verifierCipher, verifierAad))) {
              nextDek = null;
            }
          } catch {
            nextDek = null;
          }
          usedPrevious = nextDek !== null;
        }

        if (!nextDek) {
          setError("Incorrect password or damaged vault.");
          setState("error");
          throw new Error("Incorrect password or damaged vault.");
        }

        setDek(nextDek);
        setPreviousWrapWarning(usedPrevious);
        setState("unlocked");
        return nextDek;
      } catch (err) {
        if (state !== "error") {
          setError(err instanceof Error ? err.message : "Unlock failed.");
          setState("error");
        }
        throw err;
      }
    },
    [userId, metadata, state]
  );

  const lock = useCallback(() => {
    setDek(null);
    setPreviousWrapWarning(false);
    setState((current) => (current === "none" ? "none" : "locked"));
  }, []);

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      if (!userId || !metadata || !dek) throw new Error("Vault is locked.");
      const check = validatePasswordStrength(newPassword);
      if (!check.ok) throw new Error(check.reason);
      if (!metadata.authPrivateKeyWrapped || !metadata.authPrivateKeyIv) {
        throw new Error("Vault is incomplete.");
      }

      const kdf = validateKdfParams(metadata.kdf);
      const oldKek = await deriveKekInWorker(oldPassword, kdf);
      const aad = AAD.vaultDek(userId, canonicalKdf(kdf));
      const currentDek = await unwrapDek(
        metadata.wrappedDek,
        metadata.wrappedDekIv,
        oldKek,
        aad
      );
      if (!(await verifyDek(currentDek, metadata.verifierCipher, AAD.vaultVerifier(userId)))) {
        throw new Error("Old password is incorrect.");
      }

      const newKek = await deriveKekInWorker(newPassword, kdf);
      const newWrap = await rewrapDek(
        metadata.wrappedDek,
        metadata.wrappedDekIv,
        oldKek,
        aad,
        newKek,
        aad
      );
      const authKey = await unwrapAuthPrivateKey(
        metadata.authPrivateKeyWrapped,
        metadata.authPrivateKeyIv,
        currentDek,
        AAD.authKey(userId)
      );

      const challengeResponse = await fetch("/api/vault/challenge", {
        method: "POST",
      });
      if (!challengeResponse.ok) {
        throw new Error(await readError(challengeResponse));
      }
      const challenge = (await challengeResponse.json()) as {
        nonce: string;
        expiresAt: string;
        hmac: string;
      };
      const digest = await endpointDigest([
        "change-password",
        canonicalKdf(kdf),
        newWrap.wrappedDek,
        newWrap.wrappedDekIv,
        "ROTATE_VAULT_KEY",
      ]);
      const signature = await signChallenge(
        authKey,
        challengeMessage(challenge.nonce, digest)
      );

      const response = await fetch("/api/vault/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challenge: challenge.nonce,
          challengeHmac: challenge.hmac,
          signature,
          kdf,
          wrappedDek: newWrap.wrappedDek,
          wrappedDekIv: newWrap.wrappedDekIv,
          confirm: "ROTATE_VAULT_KEY",
        }),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const data = (await response.json().catch(() => ({}))) as {
        notificationSent?: boolean;
      };

      setMetadata((current) =>
        current
          ? {
              ...current,
              previousWrappedDek: current.wrappedDek,
              previousWrappedDekIv: current.wrappedDekIv,
              wrappedDek: newWrap.wrappedDek,
              wrappedDekIv: newWrap.wrappedDekIv,
              wrapChangedAt: new Date().toISOString(),
            }
          : current
      );
      setPreviousWrapWarning(false);
      return { notificationSent: data.notificationSent !== false };
    },
    [userId, metadata, dek]
  );

  const revokePreviousWrap = useCallback(async () => {
    if (!userId || !metadata || !dek) throw new Error("Vault is locked.");
    if (!metadata.authPrivateKeyWrapped || !metadata.authPrivateKeyIv) {
      throw new Error("Vault is incomplete.");
    }

    const kdf = validateKdfParams(metadata.kdf);
    const authKey = await unwrapAuthPrivateKey(
      metadata.authPrivateKeyWrapped,
      metadata.authPrivateKeyIv,
      dek,
      AAD.authKey(userId)
    );
    const challengeResponse = await fetch("/api/vault/challenge", { method: "POST" });
    if (!challengeResponse.ok) {
      throw new Error(await readError(challengeResponse));
    }
    const challenge = (await challengeResponse.json()) as {
      nonce: string;
      expiresAt: string;
      hmac: string;
    };
    const digest = await endpointDigest([
      "revoke-previous-wrap",
      canonicalKdf(kdf),
      metadata.wrappedDek,
      metadata.wrappedDekIv,
      "ROTATE_VAULT_KEY",
    ]);
    const signature = await signChallenge(
      authKey,
      challengeMessage(challenge.nonce, digest)
    );

    const response = await fetch("/api/vault/revoke-previous-wrap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challenge: challenge.nonce,
        challengeHmac: challenge.hmac,
        signature,
        kdf,
        wrappedDek: metadata.wrappedDek,
        wrappedDekIv: metadata.wrappedDekIv,
        confirm: "ROTATE_VAULT_KEY",
      }),
    });
    if (!response.ok) {
      throw new Error(await readError(response));
    }

    setMetadata((current) =>
      current
        ? { ...current, previousWrappedDek: null, previousWrappedDekIv: null }
        : current
    );
    setPreviousWrapWarning(false);
  }, [userId, metadata, dek]);

  const recover = useCallback(
    async (recoveryKey: string, newPassword: string, code: string) => {
      if (!userId || !metadata) throw new Error("Vault is not ready.");
      const check = validatePasswordStrength(newPassword);
      if (!check.ok) throw new Error(check.reason);
      if (
        !metadata.authPrivateKeyWrapped ||
        !metadata.authPrivateKeyIv ||
        !metadata.recoveryWrappedDek ||
        !metadata.recoveryIv
      ) {
        throw new Error("Vault is incomplete.");
      }

      const kdf = validateKdfParams(metadata.kdf);
      const recoveryKeyCrypto = await importRecoveryKey(recoveryKey);
      const recoveredDek = await unwrapDekWithRecoveryKey(
        metadata.recoveryWrappedDek,
        metadata.recoveryIv,
        recoveryKeyCrypto,
        AAD.recoveryDek(userId)
      );
      if (!(await verifyDek(recoveredDek, metadata.verifierCipher, AAD.vaultVerifier(userId)))) {
        throw new Error("Recovery key is incorrect.");
      }

      const authKey = await unwrapAuthPrivateKey(
        metadata.authPrivateKeyWrapped,
        metadata.authPrivateKeyIv,
        recoveredDek,
        AAD.authKey(userId)
      );
      const newKek = await deriveKekInWorker(newPassword, kdf);
      const newWrap = await rewrapDek(
        metadata.recoveryWrappedDek,
        metadata.recoveryIv,
        recoveryKeyCrypto,
        AAD.recoveryDek(userId),
        newKek,
        AAD.vaultDek(userId, canonicalKdf(kdf))
      );
      const newRecovery = await generateRecoveryKey();
      const newRecoveryWrap = await wrapDekWithRecoveryKey(
        recoveredDek,
        newRecovery.key,
        AAD.recoveryDek(userId)
      );

      const challengeResponse = await fetch("/api/vault/challenge", {
        method: "POST",
      });
      if (!challengeResponse.ok) {
        throw new Error(await readError(challengeResponse));
      }
      const challenge = (await challengeResponse.json()) as {
        nonce: string;
        expiresAt: string;
        hmac: string;
      };
      const digest = await endpointDigest([
        "recover",
        canonicalKdf(kdf),
        newWrap.wrappedDek,
        newWrap.wrappedDekIv,
        newRecoveryWrap.recoveryWrappedDek,
        newRecoveryWrap.recoveryIv,
        "ROTATE_VAULT_KEY",
      ]);
      const signature = await signChallenge(
        authKey,
        challengeMessage(challenge.nonce, digest)
      );

      const response = await fetch("/api/vault/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          challenge: challenge.nonce,
          challengeHmac: challenge.hmac,
          signature,
          kdf,
          wrappedDek: newWrap.wrappedDek,
          wrappedDekIv: newWrap.wrappedDekIv,
          recoveryWrappedDek: newRecoveryWrap.recoveryWrappedDek,
          recoveryIv: newRecoveryWrap.recoveryIv,
          confirm: "ROTATE_VAULT_KEY",
        }),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const data = (await response.json().catch(() => ({}))) as {
        notificationSent?: boolean;
      };

      setMetadata((current) =>
        current
          ? {
              ...current,
              previousWrappedDek: current.wrappedDek,
              previousWrappedDekIv: current.wrappedDekIv,
              wrappedDek: newWrap.wrappedDek,
              wrappedDekIv: newWrap.wrappedDekIv,
              recoveryWrappedDek: newRecoveryWrap.recoveryWrappedDek,
              recoveryIv: newRecoveryWrap.recoveryIv,
              wrapChangedAt: new Date().toISOString(),
            }
          : current
      );
      setDek(recoveredDek);
      setPreviousWrapWarning(false);
      setState("unlocked");
      return {
        recoveryKey: newRecovery.encoded,
        notificationSent: data.notificationSent !== false,
      };
    },
    [userId, metadata]
  );

  const clearPreviousWrapWarning = useCallback(() => {
    setPreviousWrapWarning(false);
  }, []);

  const value = useMemo<VaultContextValue>(
    () => ({
      state,
      metadata,
      dek,
      previousWrapWarning,
      migrationMode,
      error,
      setup,
      unlock,
      lock,
      changePassword,
      revokePreviousWrap,
      recover,
      refresh,
      clearPreviousWrapWarning,
    }),
    [
      state,
      metadata,
      dek,
      previousWrapWarning,
      migrationMode,
      error,
      setup,
      unlock,
      lock,
      changePassword,
      revokePreviousWrap,
      recover,
      refresh,
      clearPreviousWrapWarning,
    ]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}
