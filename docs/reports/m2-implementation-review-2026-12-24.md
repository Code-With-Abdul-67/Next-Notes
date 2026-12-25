# M2 implementation review, 2026-12-24

## Scope

Candidate `m2-r1` / `m2-r2`, base `7b2b840`, branch `xbeast`. Cumulative with the accepted M1 crypto core. Covers plan Tasks 5-8, the owner-requested folder schema, and the Task 11b schema note.

## Verdicts

- `m2-r1` (`deleg_f73c7c25`): **CHANGES REQUIRED**. Two High findings.
- `m2-r2` (`deleg_263ee6fb`): **PASS**. Both High fixes independently reproduced; no new High or Critical finding.

## High findings and fixes

1. **OTP brute force through transaction rollback.** `consumeOtp` deleted the row on a wrong code inside the rewrap transaction, so `VaultValidationError` rolled the delete back and restored the code. A stolen session could guess the `vault_delete` / `vault_reset` code repeatedly and permanently destroy the vault.
   - Fix: `VerificationCode.attempts` persisted; wrong codes increment with a conditional `updateMany` outside the rewrap transaction; five wrong codes return 429; the correct code is single-use. The rewrap transaction starts only after the OTP is consumed.
   - Evidence: unit test (`otp.test.ts`) and a real-Postgres integration test (`otp.integration.test.ts`, `OTP_INTEGRATION_DB=1`) on `next_notes_fresh3`; attempts persisted 1..5, the fifth wrong code returned 429, and the correct code after lockout also returned 429.

2. **Locked-note plaintext in localStorage.** The note editor draft autosave wrote title/content/tags for a new note even when the lock toggle was on.
   - Fix: per-user draft keys; no draft is written while `isLocked` or for a vault-view editor; drafts are not loaded into a locked editor; the legacy `note-editor-draft` and `note-editor-draft:anon` keys are purged on load; `lockVault` clears the per-user and anon keys.
   - Evidence: real browser test; a unique token typed into a locked draft, and into a vault-view editor after toggling the lock off, was absent from localStorage; the legacy and anon keys were removed on reload; the per-user key was removed on lock.

## Medium and Low fixes

- `revoke-previous-wrap` now requires a challenge HMAC and ECDSA signature over the endpoint digest; a session alone cannot clear the previous-wrap grace window.
- Failed change/recover notification emails return `notificationSent: false`; the UI shows a warning instead of silently losing the signal.
- `GET /api/vault/status` is read-only; expired previous-wrap fields are omitted and cleared on the next POST challenge.
- `POST /api/vault/challenge` calls `requireSecret` before any write and computes the HMAC before updating.
- Setup validates the verifier as a v2 ciphertext (33-byte floor) and the auth wrap as at least 64 bytes.
- The legacy `POST /api/vault/verify` route returns 503 and no longer compares a password.
- `GET /api/notes` sets `Cache-Control: no-store`.
- `.env.example` no longer mentions `prisma db push` or `scripts/migrate.mjs`; `.vitest/` is ignored.
- A recover 409 after OTP consumption now tells the client to request a new code.

## Verification

- `pnpm test`: 9 files, 44 unit tests passed, 1 integration test skipped by default.
- `OTP_INTEGRATION_DB=1` against `next_notes_fresh3`: 1 integration test passed.
- `pnpm exec tsc -p tsconfig.json --noEmit`: exit 0.
- `pnpm build`: exit 0; no app source newer than the build.
- `pnpm lint`: unchanged at the base 5 errors and 17 warnings; new files are clean.
- Migrations: `next_notes_fresh3` has `VerificationCode.attempts`, the 24-column `Vault`, and `Folder.encryptedName`; the baseline diff against the live schema is empty.
- Browser: setup, recovery-key display, encrypted note save, lock, unlock, reload-lock, change-password, old-password previous-wrap unlock with warning, new-password unlock, no password or plaintext in request bodies, and no locked-note plaintext in localStorage.

## Residual and open

- Full recovery email/OTP round-trip is not executed because the test environment has no SMTP; the recovery UI, rewrap, and OTP unit tests are in place.
- Route-level negative tests for forged challenge/signature, replay, rate limits, and concurrency are Task 16.
- Folder API and vault folder UI are Task 11b; every folder write must verify same-owner membership.
- `/api/user/delete-confirm` still uses a plaintext `Math.random` code with no attempt counter. This is pre-existing and is routed through the OTP service in Task 15; the vault OTP fix covers `vault_reset`, `vault_recover`, and `vault_delete` only.
- The live database was not migrated or modified; all tests used the disposable Postgres on `127.0.0.1:5433`.
