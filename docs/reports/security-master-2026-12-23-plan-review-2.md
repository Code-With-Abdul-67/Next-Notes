# Security Master Plan Review 2: Zero-Knowledge Hardening

Date: 2026-12-23
Plan: `docs/plans/zero-knowledge-hardening-plan.md` (Revision 2)
Audit: `docs/reports/security-master-2026-12-23.md`
Previous review: `docs/reports/security-master-2026-12-23-plan-review.md`
Repository revision: `7b2b840`
Reviewer: independent plan-level review (fresh context, read-only)
Verdict: **CHANGES REQUIRED**

## Summary

Revision 2 maps all 15 findings from the first review and 12 are adequately planned. Three High defects remain, all in the enforcement details rather than the key hierarchy. No new Critical was found: the password never reaches the server in the Revision 2 contracts, and the DEK stays in memory only.

## Blocking findings

| # | Severity | Task | Finding | Minimum correction | Negative check |
|:--|:--|:--|:--|:--|:--|
| 1 | High | Task 9, Task 2 | The wipe selects rows by a literal `NXV` prefix, but `Note.encryptedData` is base64. A real v2 blob begins with `TlhWAg`, so the selector matches every v2 row and the refusal gate never fires. | Add `isCiphertextV2` that base64-decodes and compares the first four bytes to `4E 58 56 02`; null, short, or undecodable values are v1; the gate and the delete selector use the same helper; the test fixture is produced by `encryptBytes`. | Seed one real `encryptBytes` v2 row and one v1 row. Dry-run prints counts only; the delete removes exactly one row; the v2 row remains and decrypts. With a v2 row and no dry-run, the script exits non-zero and deletes nothing. |
| 2 | High | Task 11, Task 2/7 | The AAD binds `noteId`, but `POST` accepts an optional client id. A vault note created without one gets a server cuid and is permanently undecryptable; leaving the id empty removes the anti-swap binding. | Make the client UUID mandatory for a vault write: `POST` with `isLocked: true` and no valid UUID returns 400 and writes no row; `buildAad` always uses the final non-empty noteId. | POST a locked note without an id: 400, no row. POST with `crypto.randomUUID` and the same id in the AAD: 200; after lock, reload, and unlock the title and tags round-trip. No `buildAad` call for a note omits the id. |
| 3 | High | Task 6/7, Task 5 | The previous-wrap grace window cannot be re-derived if change-password rotates the salt; the model stores only one salt and KDF set. The fallback path then always fails and the wrap change becomes an irreversible wipe after the window. | Pin the salt and KDF parameters as immutable for the vault lifetime; change-password and recover return 409 on a mismatch; the previous wrap is rebuilt from the stored values. | Change the password with a new salt: the server rejects it and the old password still unlocks. Change with the stored salt: the old password unlocks via `previousWrappedDek` with the warning. A unit test asserts the previous-wrap AAD uses values present in the `Vault` row. |

## Non-blocking findings

| # | Severity | Task | Finding | Correction |
|:--|:--|:--|:--|:--|
| 4 | Medium | Task 6/7 | `wrapChangedAt` is stored but no task enforces the 7-day bound or deletes the previous wrap. | Status omits the previous wrap after 7 days and lazily clears it; add an owner-only `revoke-previous-wrap`; test the expiry. |
| 5 | Medium | Task 6 | A null `authPublicKey` can make the proof check fail open. | Change and recover return 403/409 when any required key field is null, before reading the body; add the null-row test. |
| 6 | Medium | Task 15 | `VerificationCode.email` remains unique, so purposes overwrite each other. | Use `@@unique([email, purpose])`; `consumeOtp` uses the composite key; issuing one purpose deletes only that row. |
| 7 | Medium | Task 13/15 | `empty-bin` deletes every deleted row with only a session, including locked notes. | Delete only deleted, non-locked notes and report the locked count, or return 409 and require the OTP plus `DELETE_VAULT` flow. |
| 8 | Medium | Task 11 | A note can become unlocked while ciphertext remains, and the bin fallback does exactly that after a decrypt failure. | A note may not become unlocked while `encryptedData` is non-empty; the client must clear the ciphertext and send plaintext in the same PUT; the bin fallback sends only `isDeleted`. |
| 9 | Medium | Task 6/7 | The ECDSA signature covers only the nonce, so a captured challenge can be replayed with a different wrap. | Sign the nonce plus a hash of the canonical KDF, wrappedDek, and wrappedDekIv; consume the challenge in a transaction; refuse if `wrapChangedAt` changed; test replay and concurrency. |
| 10 | Medium | Task 2/11 | Same-note rollback is not covered by the AAD. | Add a per-note revision counter or document the residual risk explicitly and do not claim rollback detection. |
| 11 | Medium | Task 5/10/16 | A baseline from the model can drift from the live db-push schema, and `migrate dev` can reset a database it considers drifted. | Generate the baseline with `prisma migrate diff` from a copy of the live database and require an empty diff; use `migrate deploy` on named disposable databases. |
| 12 | Medium | Task 10 | `src/app/api/user/settings/route.ts` still selects `vaultPassword`; the drop breaks it. | Add the route to Task 10; replace the flag with `Vault` row existence or read `/api/vault/status`; test a 200 response. |
| 13 | Low | Section 1, Task 2 | The hierarchy block still shows unprefixed AAD. | Use `buildAad` for every AAD and add a domain-separation test. |
| 14 | Low | Task 2/7 | `rg frontend/lib/crypto` matches the new directory and cannot detect the legacy module. | Search for `legacy-crypto` and the literal `lib/crypto.ts` path; add the legacy file to Task 7's deletion list. |
| 15 | Low | Task 8/15 | The account-delete route and recovery password policy are deferred. | Remove the session-only `DELETE /api/user`; recovery enforces 12+ and an 8-character recovery sends no request. |
| 16 | Low | Task 1 | `scripts/migrate.mjs` survives behind an env guard. | Delete it and remove `accept-data-loss` from the tree. |
| 17 | Low | Section 4 | The dependency list contradicts the wipe-before-deploy rule. | State the runbook order explicitly and make the wipe gate abort if a `Vault` row exists. |

## Positive observations

1. The key hierarchy remains correct: random DEK, password-derived KEK used only for wrap and unwrap, local verifier, no server-side password hash, and no password field in any Revision 2 contract.
2. The ECDSA P-256 pair wrapped by the DEK closes the core of finding 1: a session plus OTP holder without the DEK cannot produce a signature.
3. The build change in Task 1 plus the explicit `db:migrate` release step removes the pre-wipe DDL that finding 4 described.
4. Task 11's merged-row invariant is genuine server-side enforcement, not a UI restriction; the bin and purge changes keep locked notes encrypted and exempt from the 30-day purge.
5. Task 12's fail-closed rendering and first-load draft purge are testable as written; the DEK stays in memory only.

## Next step

Revision 3 addresses every finding above. A focused re-review must confirm the three High corrections and check for new High or Critical issues before implementation starts.
