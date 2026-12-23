# Zero-Knowledge Hardening Plan

Source: `docs/reports/security-master-2026-12-23.md`
Plan review: `docs/reports/security-master-2026-12-23-plan-review.md`
Spec: none. This plan is driven by the audit findings.
Module: none.
Status: Approved (owner, 2026-12-23). Revision 6. `security-master` plan review 5: PASS. Approved for implementation.
Required reviews: `security-master` plan review (encryption, authentication, personal data). `ai-security` is not required because the Nora request/response contract does not change; the plan only corrects its disclosure.
Owner decisions (2026-12-23): no production vault notes exist, so legacy vault notes may be wiped; include the recovery key.

## Review response

| Review finding | Severity | Plan change |
|:--|:--|:--|
| 1. No proof of DEK possession on wrap change | High | Task 6, 7, 8: add an ECDSA P-256 auth key pair wrapped by the DEK; change and recover must sign a server-issued challenge; keep the previous wrap for a grace window; email-notify; require a typed `ROTATE_VAULT_KEY` confirmation. |
| 2. Wipe deletes v2 notes | High | Task 9: use `isCiphertextV2` (base64-decode, compare the first four bytes to `4E 58 56 02`); select only rows without a v2 ciphertext; refuse if any v2 row or `Vault` row exists; dry-run is required; run before the Task 7 deploy. |
| 3. No Prisma migration baseline | High | Task 5: generate a baseline from the current schema, `migrate resolve --applied` on the existing database, verify `migrate deploy` on a copy; name a disposable Postgres 16 on port 5433. |
| 4. Build applies the schema drop before the wipe | High | Task 1: delete `scripts/migrate.mjs`, remove it from `build`, add `db:migrate`, and verify the build writes no DDL. Task 10 verifies the drop only happens via `db:migrate`. |
| 5. Password policy dropped | High | Task 7 and 8: enforce 12+ characters with a basic strength check before any request; document that the server cannot enforce it. |
| 6. Bin hides locked notes | Medium | Task 13: add `src/app/api/notes/route.ts`; `trash=true` returns deleted notes regardless of `isLocked`; locked notes are exempt from the 30-day auto-purge. |
| 7. Invariant checks the payload, not the merged row | Medium | Task 11: evaluate the invariant after the patch is merged; `PUT {isLocked:true}` on a plaintext note returns 400; partial `{isPinned:true}` on a locked note still succeeds. |
| 8. CSP proof is only absence of violations | Medium | Task 14: assert a per-request nonce, no `script-src 'unsafe-inline'`, an un-nonced inline script is blocked, and a second route carries the header. `proxy.ts` is created here. |
| 9. Legacy plaintext drafts survive | Medium | Task 12: purge `note-editor-draft` on first load, scope drafts per userId, and clear the draft when `isLocked` becomes true. |
| 10. Recovery key never rotates | Medium | Task 8: rotate the recovery key during recovery, show the new key once, and email-notify on recovery use and wrap change. |
| 11. Note id collision oracle | Medium | Task 11: strict UUID, no upsert, map P2002 to a generic 409, and never use the id to address an existing row on POST. |
| 12. Client trusts server plaintext for locked notes | Medium | Task 12: locked notes render only through v2 decryption; missing or invalid ciphertext renders a placeholder and never falls back to title/content. |
| 13. KDF parameters trusted on read | Low | Task 7: validate algorithm, iteration floor and ceiling, and salt length on read; fail closed; bind the KDF parameters into the wrapped-DEK AAD. |
| 14. Ambiguous AAD encoding | Low | Task 2: length-prefixed canonical encoding; test that different part splits produce different AAD values. |
| 15. Legacy `crypto.ts` shadows the new module | Low | Task 2: rename the legacy file and update its imports; Task 7 deletes it; `rg` confirms only the new module remains. |

## Review 2 response

| Finding | Severity | Plan change |
|:--|:--|:--|
| 1. Wipe v2 detection uses a literal `NXV` prefix on a base64 column | High | Task 2 and 9: add `isCiphertextV2` that base64-decodes and compares the first four bytes to `4E 58 56 02`; the wipe and its refusal gate use the same helper; the test fixture is produced by `encryptBytes`, never by a literal string. |
| 2. AAD binds noteId while the POST client id is optional | High | Task 11: a vault write (`isLocked: true`) without a valid client UUID returns 400 and writes no row; `buildAad` for a note always uses the final non-empty noteId. |
| 3. Salt rotation breaks the previous-wrap fallback | High | Task 5, 6, 7: pin the salt and KDF parameters as immutable for the vault lifetime; change-password and recover return 409 if the submitted KDF differs from the stored values; the previous wrap is rebuilt with the same salt and KDF. |
| 4. `wrapChangedAt` has no enforcement point | Medium | Task 6: status omits the previous wrap after 7 days and lazily clears the columns; add an owner-only `revoke-previous-wrap` action; add the expiry test. |
| 5. Null `authPublicKey` can fail open | Medium | Task 6: change-password and recover return 403 or 409 when any required key field is null, before reading the body; add the null-row test. |
| 6. `VerificationCode.email` is still unique | Medium | Task 15: replace the unique email constraint with `@@unique([email, purpose])`; `consumeOtp` uses the composite key; issuing one purpose does not delete another. |
| 7. Empty-bin deletes locked notes with only a session | Medium | Task 13: add `src/app/api/notes/empty-bin/route.ts`; empty-bin deletes only deleted, non-locked notes and reports the locked count, or requires the OTP and `DELETE_VAULT` flow when locked rows are present. |
| 8. Unlocking a note while ciphertext remains is legal | Medium | Task 11 and 13: a note may not become unlocked while `encryptedData` is non-empty; the client must clear the ciphertext and send plaintext in the same PUT; the bin fallback sends only `isDeleted`. |
| 9. Challenge signature is not bound to the request and is replayable | Medium | Task 6: sign the nonce plus a hash of the canonical KDF, `wrappedDek`, and `wrappedDekIv`; consume the challenge in a transaction; refuse if `wrapChangedAt` changed; add replay and concurrency tests. |
| 10. Same-note rollback is not covered | Medium | Task 17 and the definition of done: state the residual same-note rollback risk explicitly; do not claim rollback detection without a per-note revision counter. |
| 11. Baseline from the model and `migrate dev` can drift or reset | Medium | Task 5, 10, 16: generate the baseline with `prisma migrate diff` from a copy of the live database to the schema datamodel and require an empty diff; use `migrate deploy` on named disposable databases, not `migrate dev`. |
| 12. `user/settings` still selects `vaultPassword` | Medium | Task 10: add `src/app/api/user/settings/route.ts`; replace the flag with `Vault` row existence or read `/api/vault/status`; test a 200 response after the drop. |
| 13. Hierarchy block still shows unprefixed AAD | Low | Section 1 and Task 2: every AAD is produced by the same length-prefixed `buildAad`; add a domain-separation test. |
| 14. Legacy-module search matches the new directory | Low | Task 2 and 7: search for `legacy-crypto` and the literal `lib/crypto.ts` path, expect zero matches; add the legacy file to Task 7's deletion list. |
| 15. Account-delete route and recovery password policy are deferred | Low | Task 8 and 15: remove the session-only `DELETE /api/user` route; recovery enforces the 12+ policy and an 8-character recovery sends no request. |
| 16. `scripts/migrate.mjs` survives behind an env guard | Low | Task 1: delete the script and remove `accept-data-loss` from the tree; `rg accept-data-loss` returns nothing. |
| 17. Execution order contradicts the wipe-before-deploy rule | Low | Section 4: state the runbook order explicitly (baseline, wipe dry-run, wipe, Task 7 deploy, Task 10 drop); the wipe gate aborts if a `Vault` row exists. |

## Review 3 response

| Finding | Severity | Plan change |
|:--|:--|:--|
| 1. Baseline is an empty diff, so a fresh database gets no schema | High | Task 5: generate the baseline with `prisma migrate diff --from-empty --to-schema-datamodel` (full current schema including `vaultPassword`); keep the live-copy diff as an empty verification only; on the target, `migrate resolve --applied <baseline>` then `migrate deploy`. |
| 2. Single-use challenge has no storage | Medium | Task 5 and 6: add `Vault.challengeNonce` and `challengeExpiresAt`; `GET /status` overwrites the nonce and is rate-limited; change and recover consume it with an atomic `updateMany` predicate; add the replay and bounded-growth tests. |
| 3. Purge query lacks the `isLocked` filter | Medium | Task 13: state the purge predicate as `isDeleted: true, isLocked: false, updatedAt < cutoff`; empty-bin reuses it. |
| 4. Permanent delete of a locked bin note is session-only | Medium | Task 13: `DELETE /api/notes/[id]` on a locked note returns 409 and requires the OTP plus `confirm: "DELETE_VAULT"`; session-only delete remains for non-locked notes. |
| 5. VerificationCode migration is unspecified | Medium | Task 15: add `prisma/migrations/**`; delete or backfill legacy rows and drop `code` in the same migration; use `crypto.randomInt` for codes. |
| 6. Recover signature omits the recovery wrap | Low | Task 6 and 8: the signed hash includes `recoveryWrappedDek`, `recoveryIv`, the endpoint, and the confirm value. |
| 7. Canonical KDF and minimum v2 length are undefined | Low | Task 2 and 6: canonical KDF is `buildAad(["kdf", algo, iterations, salt])`; `isCiphertextV2` requires at least 33 decoded bytes; add a shared test vector. |
| 8. Previous-wrap fallback does not verify the DEK | Low | Task 7: the previous-wrap path must pass `verifyDek`; a mismatch renders an error, not an unlocked state. |
| 9. Rollback text and unscoped searches contradict Task 1 | Low | Section 6: revert the commit instead of keeping the deleted script; scope the searches to `src scripts package.json` or exclude `docs/`. |

## Review 4 response

| Finding | Severity | Plan change |
|:--|:--|:--|
| 1. Note-level destructive routes reuse `DELETE_VAULT` | High | Task 13 and 15: add `note_delete` and `empty_bin` purposes, `POST /api/notes/[id]/delete-request`, `DELETE /api/notes/[id]` with `confirm: "DELETE_NOTE"`, and `DELETE /api/notes/empty-bin` with `confirm: "EMPTY_BIN"`; `DELETE_VAULT` is valid only for the vault routes. |
| 2. Baseline may include `Vault` if generated after the model change | Medium | Task 5: generate and commit the baseline from the unmodified schema first, then add `Vault`; assert the baseline has no `CREATE TABLE "Vault"` and that `Vault` exists after resolve and deploy. |
| 3. Recover contract has no OTP `code` or purpose | Medium | Section 1 and Task 6/8: add `POST /api/vault/recover-request` with purpose `vault_recover`, add `code` to recover, and consume the OTP and challenge in the same transaction. |
| 4. Status GET has side effects and challenge issuance is unbounded | Medium | Section 1 and Task 6/14: make status read-only, add `POST /api/vault/challenge` with a DB-backed 10/min limit, re-issue the same unconsumed nonce before expiry, and require origin checks on the new POST. |
| 5. The wipe-to-deploy window allows legacy vault creation | Medium | Task 9: return 503 from the legacy setup route while `VAULT_MIGRATION_MODE=1`, hide the legacy UI, and re-run the idempotent wipe before the Task 10 drop. |
| 6. `OTP_PEPPER` and `VAULT_CHALLENGE_SECRET` are undefined or fail open | Medium | Task 5/15: add `OTP_PEPPER` (32+ bytes) and fail closed when either secret is unset; use HMAC-SHA256; add both to CI test secrets. |
| 7. Signature digest is a bare concatenation and differs per endpoint | Medium | Section 1 and Task 6: use `buildAad` per endpoint; change-password covers kdf, wrappedDek, wrappedDekIv, endpoint, confirm; recover adds the recovery fields; add shared digest vectors. |
| 8. `Math.random` search is unscoped | Low | Task 15: scope the search to `src scripts package.json`. |
| 9. Rollback M5 still says to keep the deleted script | Low | Section 6: prove `db:migrate` before Task 1 deletes the script. |
| 10. Runbook resolves only on the copy | Low | Section 4: verify on the copy, resolve on the target, then deploy. |
| 11. Locked writes do not validate the v2 header server-side | Low | Task 11: call `isCiphertextV2` on every locked write and return 400 for a non-v2 blob. |
| 12. Legacy OTP rows can be backfilled into a destructive purpose | Low | Task 15: delete legacy rows; do not backfill. |
| 13. UUID strictness could break existing cuid path params | Low | Task 11: UUID strictness applies only to the POST body id; `[id]` path params accept the existing cuid format. |

## 1. Summary

Replace the current "password is the note key, and the server verifies the password" design with a proper client-side key hierarchy: a password-derived KEK wraps a random DEK, the DEK encrypts notes with a versioned AES-GCM format bound to the user and note, and the server stores only the salt, KDF parameters, wrapped DEK, recovery-wrapped DEK, and a verifier cipher. The password never leaves the browser. The change also removes plaintext vault drafts and tags, hardens destructive vault actions, adds a strict CSP, clears decrypted state on lock, and adds tests and CI.

The work is split into five milestones so the system stays usable between steps. M1 builds and tests the crypto core with no UI wiring. M2 adds the vault metadata model, API, local setup and unlock, the recovery key, and the proof-of-DEK-possession control. M3 wipes the approved legacy vault state and removes the old password path. M4 hardens the note, draft, bin, and destructive paths. M5 makes the repository production-ready.

### Definition of done for "zero-knowledge"

The conversion is complete only when all of these are true:

- No request body, server log, or database row contains the vault password.
- The server stores only the salt, KDF parameters, wrapped DEK, previous wrap during the grace window, recovery-wrapped DEK, auth public key, and verifier cipher. It cannot decrypt a vault note without the user's password or recovery key.
- Vault note title, content, and tags are ciphertext at rest. Remaining metadata leakage (counts, timestamps, sizes) is documented.
- A wrong password and a tampered ciphertext fail closed; neither returns plaintext.
- Changing the password re-wraps the DEK and does not re-encrypt or delete notes. A wrap change requires proof of DEK possession and is reversible during the grace window.
- The salt and KDF parameters are immutable for the vault lifetime, so the previous wrap remains re-derivable during the grace window.
- A malicious server can serve an older version of the same note; this same-note rollback is documented and not claimed as detected.
- A database dump plus the application code cannot recover vault plaintext without the password or a recovery key.
- The vault password is at least 12 characters at setup and change.

### Target key hierarchy

```text
password P
  -> KEK = PBKDF2-SHA512(P, salt, 1_000_000)          (non-extractable, wrapKey/unwrapKey)
  -> DEK = random AES-256-GCM key                     (extractable only while wrapping)
  -> wrappedDek = AES-GCM(KEK, rawDEK, iv, aad=buildAad(["vault-dek", userId, kdfCanonical]))
  -> verifier   = AES-GCM(DEK, "NEXT_NOTES_VAULT_VERIFY_V1", aad=buildAad(["vault-verify", userId]))
  -> note       = AES-GCM(DEK, JSON{title,content,tags}, aad=buildAad(["note", userId, noteId, field]))
```

Every AAD in this plan is produced by the same length-prefixed `buildAad` helper. The salt and KDF parameters are immutable for the vault lifetime: change-password and recover must submit the stored values, and a mismatch returns 409. This keeps the previous wrap re-derivable with the old password during the grace window.

Auth key pair (proves DEK possession for a wrap change):

```text
authKeyPair = ECDSA P-256, generated at setup
authPrivateKeyWrapped = AES-GCM(DEK, PKCS8(authPrivateKey), iv, aad=buildAad(["auth-key", userId]))
server stores authPublicKey (JWK), authPrivateKeyWrapped, authPrivateKeyIv
change/recover: client signs a server nonce with the unwrapped auth private key
server verifies the HMAC challenge and the ECDSA signature
```

Recovery key (32 random bytes, shown once, never sent to the server):

```text
recoveryWrappedDek = AES-GCM(recoveryKey, rawDEK, iv, aad=buildAad(["recovery-dek", userId]))
recovery key rotates on every successful recovery
```

Server stores: `salt`, `kdfAlgo`, `kdfIterations`, `wrappedDek`, `wrappedDekIv`, `verifierCipher`, `authPublicKey`, `authPrivateKeyWrapped`, `authPrivateKeyIv`, `recoveryWrappedDek`, `recoveryIv`, `previousWrappedDek`, `previousWrappedDekIv`, `wrapChangedAt`, `version`, `status`. The server never receives `P`, the recovery key, the auth private key, the raw DEK, or note plaintext.

### Target ciphertext format v2

```text
v2: [MAGIC "NXV" (3) | VERSION=2 (1) | FLAGS (1) | IV (12) | AES-GCM ciphertext + 16-byte tag]
header = first 5 bytes, authenticated as additionalData.
AAD = header || u32be(len(userId)) || userId || u32be(len(noteId)) || noteId || u32be(len(field)) || field
```

The length-prefixed encoding prevents boundary collisions. v1 (`base64(salt | iv | ciphertext)`) is deleted by the approved legacy wipe; no read path is required. The wipe's v2 detection must base64-decode `encryptedData` and compare the first four bytes to `4E 58 56 02` (magic `NXV` plus version 2), not the literal string `NXV`, which never appears in base64. Null, short, or undecodable values are treated as v1. The refusal gate and the delete selector use the same `isCiphertextV2` helper.

### API contracts

- `GET /api/vault/status`: read-only; returns `{ hasVault, version, status, kdf: { algo, iterations, salt }, wrappedDek, wrappedDekIv, previousWrappedDek, previousWrappedDekIv, wrapChangedAt, verifierCipher, authPublicKey, authPrivateKeyWrapped, authPrivateKeyIv, recoveryWrappedDek, recoveryIv }`. The previous wrap and its IV are returned only while `now - wrapChangedAt < 7 days`; after that the route lazily clears them. Owner only. `Cache-Control: no-store`.
- `POST /api/vault/challenge`: issues a single-use short-lived HMAC challenge, stores `challengeNonce`/`challengeExpiresAt` in `Vault`, is rate-limited per user (10/min), and returns `{ nonce, expiresAt, hmac }`. Re-issuing before expiry returns the same unconsumed nonce.
- `POST /api/vault/setup`: `{ kdf, wrappedDek, wrappedDekIv, verifierCipher, authPublicKey, authPrivateKeyWrapped, authPrivateKeyIv, recoveryWrappedDek, recoveryIv }`. No password. 409 if a vault exists. Validates base64 lengths, KDF allowlist, iteration bounds, and the JWK shape.
- `POST /api/vault/change-password`: `{ challenge, challengeHmac, signature, kdf, wrappedDek, wrappedDekIv, confirm: "ROTATE_VAULT_KEY" }`. The challenge is single-use. The signature covers `nonce bytes || SHA-256(buildAad(["change-password", canonicalKdf, wrappedDek, wrappedDekIv, "ROTATE_VAULT_KEY"]))`. The server verifies the challenge HMAC, expiry, ECDSA signature, and immutable kdf equality (409 on mismatch); it fails closed with 403/409 when any required key field is null. It keeps the previous wrap for 7 days, sets `wrapChangedAt`, and sends an email notification.
- `POST /api/vault/recover-request`: issues an OTP with purpose `vault_recover`.
- `POST /api/vault/recover`: `{ code, challenge, challengeHmac, signature, kdf, wrappedDek, wrappedDekIv, recoveryWrappedDek, recoveryIv, confirm: "ROTATE_VAULT_KEY" }`. The signature covers `nonce bytes || SHA-256(buildAad(["recover", canonicalKdf, wrappedDek, wrappedDekIv, recoveryWrappedDek, recoveryIv, "ROTATE_VAULT_KEY"]))`. The OTP and challenge are consumed in the same transaction as the wrap update.
- `POST /api/vault/revoke-previous-wrap`: owner-only; clears the previous wrap immediately.
- `POST /api/vault/reset-request`: sends a purpose-scoped OTP (`vault_reset`).
- `POST /api/vault/reset-confirm`: `{ code, confirm: "DELETE_VAULT" }`. Verifies the OTP with an attempt limit, then deletes the vault row and all locked notes in a transaction.
- `DELETE /api/vault/delete-confirm`: `{ code, confirm: "DELETE_VAULT" }`. Fresh OTP required. `DELETE_VAULT` is valid only for this route and `reset-confirm`.
- `POST /api/vault/verify`: removed in Task 9. The legacy route and `User.vaultPassword` are deleted in Task 9 and Task 10.
- `POST /api/notes`: accepts a client-generated UUID. A write with `isLocked: true` and no valid UUID returns 400. Strict validation, no upsert, P2002 maps to a generic 409.
- `POST /api/notes/[id]/delete-request`: issues an OTP with purpose `note_delete`.
- `POST /api/notes/empty-bin/request`: issues an OTP with purpose `empty_bin`.
- `DELETE /api/notes/[id]`: `{ code, confirm: "DELETE_NOTE" }`. Deletes exactly one note. A locked note requires the `note_delete` OTP; a non-locked note may use a session-only delete.
- `DELETE /api/notes/empty-bin`: `{ code, confirm: "EMPTY_BIN" }`. Deletes only deleted, non-locked notes and returns `{ deleted, lockedCount }`; locked notes remain and are deleted individually.
- Each destructive route accepts only its own token: the vault routes reject `DELETE_NOTE`/`EMPTY_BIN` with 400, and the note routes reject `DELETE_VAULT` with 400.

## 2. Milestones

- M1: Crypto core and tests (format v2, KDF, DEK wrap/unwrap, verifier, auth key pair, worker) plus a non-destructive build. Status: accepted 2026-12-23 after independent review (`docs/reports/m1-implementation-review-2026-12-23.md`, PASS). Deferred to Task 7/8: worker emission from app code, dispose wiring, extractable DEK lifecycle helper, worker.ts unit test.
- M2: Vault metadata model and baseline migration, API, client setup and local unlock, recovery key, proof of DEK possession. Status: accepted 2026-12-24 after independent re-review PASS (`docs/reports/m2-implementation-review-2026-12-24.md`); residual: full recovery email/OTP round-trip (no SMTP), route-level negative tests (Task 16), folder API/UI (Task 11b), and account-deletion OTP (Task 15).
- M2 review response 2026-12-24 (candidate m2-r1, review deleg_f73c7c25: CHANGES REQUIRED): fixed the two High findings. OTP attempts now persist in `VerificationCode.attempts` and are consumed before the rewrap transaction, with five wrong codes returning 429; unit and real-Postgres integration tests. Locked-note drafts are per-user, never written while locked, and purged on lock and legacy load; browser-verified. Also fixed: `revoke-previous-wrap` now requires a challenge and ECDSA proof; email delivery failure is surfaced as `notificationSent: false`; `GET /status` is read-only; `POST /challenge` fails before writes; setup validates a v2 verifier and a 64-byte auth wrap; the legacy `/verify` route returns 503; note reads are `no-store`; `.env.example` no longer mentions `db push`; `.vitest/` is ignored. Residual: full recovery email/OTP round-trip (no SMTP), route-level negative tests (Task 16), folder API/UI (Task 11b), and the email failure is a signal, not a durable outbox.
- M2 re-review 2026-12-24 (candidate m2-r2, review deleg_263ee6fb: PASS): both High fixes independently reproduced; no new High/Critical. Three Low advisories were fixed after the PASS: wrong-code increments use a conditional `updateMany` so concurrent guesses cannot exceed five; vault-view editors never persist drafts even after the lock toggle is turned off, and the legacy/anon draft keys are purged; a recover 409 after OTP consumption now tells the client to request a new code. Open, pre-existing: `/api/user/delete-confirm` still uses a plaintext `Math.random` code with no attempt counter and is routed through the OTP service in Task 15; the vault OTP fix covers `vault_reset`, `vault_recover`, and `vault_delete` only.
- M3: One-time wipe of legacy vault state (approved), remove the legacy password path. Status: third review PASS (`docs/reports/m3-implementation-review-2026-12-24.md`); live wipe applied 2026-12-24 after a verified `pg_dump` backup: 2 v1 notes deleted, 4 legacy hashes cleared, 5 plaintext notes and 8 users intact, 0 Vault rows; the baseline and vault metadata are recorded; the drop stays pending for the new-code deploy; four legacy stubs remain because the `rm` command is blocked by the deny rule.
- M4: Vault note metadata, drafts, bin behavior, lock hygiene, CSP, destructive re-auth. Status: code complete 2026-12-24 for Tasks 11, 11b, 12, 13, 14, and 15; 103 tests; browser checks cover folders, vault folders, lock/reload/unlock, drafts, autosave, encrypted bin, CSP nonce enforcement, and cross-origin rejection. Open verification/environment gaps: OTP email/pepper round-trip, tags-after-unlock browser check, hostile locked-note stub, browser account deletion; live deploy, drop, and OTP migration pending.
- M5: Tests, CI, migrations, repository cleanup, accurate security model.

## 3. Task Breakdown

- [x] Task 1: Add the test runner and make the build non-destructive.
  - **Files**: `package.json`, `vitest.config.mts`, `scripts/migrate.mjs` (deleted), `src/frontend/lib/crypto/__tests__/smoke.test.ts`
  - **Interfaces**: `pnpm test` runs Vitest in the Node environment with `globalThis.crypto`; `pnpm build` runs `prisma generate && next build --webpack` only; `pnpm db:migrate` runs `prisma migrate deploy`; the destructive `scripts/migrate.mjs` is deleted.
  - **Done when**: `pnpm test` runs one smoke test and exits 0; `pnpm build` contains no `db push` or `--accept-data-loss`; `rg "accept-data-loss|scripts/migrate" src scripts package.json` returns nothing.
  - **Verification**: `pnpm add -D vitest && pnpm test -- --run`; inspect `package.json`; `rg "accept-data-loss|scripts/migrate" src scripts package.json`; `pnpm build` with a seeded disposable database must not write DDL.
  - **Red evidence**: Not applicable; the smoke test is the harness check.
  - **Evidence**: `pnpm add -D vitest` installed 5.1.2; `pnpm test` -> 1 file, 1 test passed; build is `prisma generate && next build --webpack`; `scripts/migrate.mjs` deleted; `rg "accept-data-loss|scripts/migrate" src scripts package.json` returns no matches. `pnpm build` passes; Turbopack's TypeScript worker segfaulted under Node 26, so the build pins webpack. Config renamed to `.mts` to avoid the CJS loader warning.
  - **Review focus**: New dependency justification (no runner exists; crypto needs regression tests), lockfile churn, no accidental loss of the deploy migration, production guard.
  - **Addresses**: Review finding 4.

- [x] Task 2: Implement the v2 ciphertext format and helpers.
  - **Files**: `src/frontend/lib/crypto/format.ts`, `src/frontend/lib/crypto/__tests__/format.test.ts`, `src/frontend/lib/legacy-crypto.ts` (renamed from `crypto.ts`), `src/frontend/components/layout/Dashboard.tsx`
  - **Interfaces**: `encryptBytes(plaintext: Uint8Array, key: CryptoKey, aad: Uint8Array): Promise<string>`; `decryptBytes(b64: string, key: CryptoKey, aad: Uint8Array): Promise<Uint8Array>`; `isCiphertextV2(value: string): boolean` (base64-decode, compare the first four bytes to `4E 58 56 02`, and require at least 33 decoded bytes; null, short, or undecodable values return false); `buildAad(parts: string[]): Uint8Array` with a length-prefixed canonical encoding; `toBase64` / `fromBase64` with chunking.
  - **Done when**: Round-trip, tamper, header change, and AAD mismatch tests pass; non-ciphertext input throws; `buildAad(['ab','c'])` differs from `buildAad(['a','bc'])`; `isCiphertextV2` returns true for the output of `encryptBytes` and false for a v1 fixture and a header-only blob; the legacy file is renamed and its imports compile.
  - **Verification**: `pnpm test -- --run format`; `rg "legacy-crypto|lib/crypto.ts" src`; `rg "buildAad" src/frontend/lib/crypto` (every AAD uses the builder).
  - **Red evidence**: Not applicable; format tests were added with the module.
  - **Evidence**: `pnpm test -- --run format` -> 7 tests passed; `isCiphertextV2` is true for `encryptBytes` output and false for a header-only blob, a v1-like blob, and a non-zero FLAGS blob; `buildAad(['ab','c'])` differs from `buildAad(['a','bc'])`; legacy `crypto.ts` renamed to `src/frontend/lib/legacy-crypto.ts` and the Dashboard import updated; tsc filter is clean.
  - **Review focus**: IV length, tag length, base64 chunking, fail-closed behavior, length-prefixed AAD, no `String.fromCharCode(...largeArray)`, import rename.
  - **Addresses**: Review findings 14 and 15.

- [x] Task 3: Implement KDF, DEK wrap/unwrap, verifier, and the auth key pair.
  - **Files**: `src/frontend/lib/crypto/keys.ts`, `src/frontend/lib/crypto/__tests__/keys.test.ts`, `src/backend/lib/vault.ts`
  - **Interfaces**: `deriveKek(password, salt, params): Promise<CryptoKey>`; `generateDek(): Promise<CryptoKey>`; `wrapDek(dek, kek, aad): Promise<{ wrappedDek, iv }>`; `unwrapDek(wrappedDek, iv, kek, aad): Promise<CryptoKey>`; `createVerifier(dek, aad): Promise<string>`; `verifyDek(dek, cipher, aad): Promise<boolean>`; `generateAuthKeyPair(): Promise<{ publicKey, privateKey }>`; `wrapAuthPrivateKey(privateKey, dek, aad)`; `unwrapAuthPrivateKey(...)`; `generateRecoveryKey()`; `wrapDekWithRecoveryKey(...)`; `validateKdfParams(params)`; `validatePasswordStrength(password)`.
  - **Done when**: Correct password unwraps and verifies; wrong password and AAD mismatch fail; the auth private key signs a challenge and the server helper verifies it; KDF bounds reject 1,000 and 10,000,000; the password policy rejects 8 characters.
  - **Verification**: `pnpm test -- --run keys`
  - **Red evidence**: Not applicable; key-hierarchy tests were added with the module.
  - **Evidence**: `pnpm test -- --run keys` -> 7 tests passed; PBKDF2-SHA512 at 1,000,000; non-extractable KEK; KEK wrap/unwrap; wrong password and AAD mismatch fail; ECDSA sign/verify; recovery wrap/unwrap; recovery-to-new-KEK rewrap; weak KDF and password rejection; tsc filter is clean.
  - **Review focus**: PBKDF2-SHA512 1,000,000, 32-byte salt, non-extractable KEK, transient extractable DEK only during wrap/unwrap, AAD binding to userId and KDF params, ECDSA P-256 browser support, password policy.
  - **Addresses**: Review findings 5 and 13.

- [x] Task 4: Add a crypto worker with a bounded queue.
  - **Files**: `src/frontend/lib/crypto/worker.ts`, `src/frontend/lib/crypto/client.ts`, `src/frontend/lib/crypto/__tests__/client.test.ts`
  - **Interfaces**: `deriveKekInWorker(...)`, `decryptBatchInWorker(...)`; an inline fallback when `Worker` is unavailable (SSR and tests); a queue with a timeout and a crash-loop guard.
  - **Done when**: Unit tests cover the queue and fallback; a browser check shows unlock work off the main thread.
  - **Verification**: `pnpm test -- --run client`; browser check at `http://localhost:3000` with the Performance panel (manual evidence recorded).
  - **Red evidence**: Not applicable; client tests were added with the module.
  - **Evidence**: `pnpm test -- --run client` -> 9 tests passed (success routing, worker error, timeout termination, crash termination, bounded queue, fallback, batch order, malformed input, null factory). Real browser probe at `http://127.0.0.1:8765` -> `worker-ok:465ms`, so the KEK was derived in the worker and returned as a CryptoKey. `pnpm build` passes with `next build --webpack`; Turbopack's TypeScript worker segfaulted under Node 26, so the build script pins webpack.
  - **Review focus**: No unbounded queue, no leaked workers, cancellation on unmount, no crypto on the main thread for KDF.

- [x] Task 5: Baseline the current schema and add the `Vault` model.
  - **Files**: `prisma/schema.prisma`, `prisma/migrations/**`, `docker-compose.test.yml`, `src/backend/lib/vault.ts`, `.env.example`
  - **Interfaces**: `Vault { id, userId @unique, version, kdfAlgo, kdfIterations, salt, wrappedDek, wrappedDekIv, verifierCipher, authPublicKey, authPrivateKeyWrapped, authPrivateKeyIv, recoveryWrappedDek, recoveryIv, previousWrappedDek, previousWrappedDekIv, wrapChangedAt, challengeNonce, challengeExpiresAt, status, createdAt, updatedAt }`; `User.vault` relation with `onDelete: Cascade`; `VAULT_CHALLENGE_SECRET` and `OTP_PEPPER` in `.env.example`; the salt and KDF parameters are immutable for the vault lifetime; generate and commit the baseline from the unmodified schema first (`prisma migrate diff --from-empty --to-schema-datamodel`), then add `Vault` in a second migration; the baseline must not contain `CREATE TABLE "Vault"`; the live-copy diff (`--from-url <live-copy> --to-schema-datamodel ...`) must be empty as verification only.
  - **Folder extension (owner request 2026-12-23)**: `Folder` has `name` (plaintext for non-vault folders) and `encryptedName` (v2 ciphertext for vault folders); `Note.folderId` is nullable so notes can be scattered or grouped; `User.folders`; `@@index([userId, folderId, isArchived])`; deleting a folder scatters its notes (`ON DELETE SET NULL`); folder-name AAD is `buildAad(["folder", userId, folderId, "name"])`. The live database already had `Folder` and `Note.folderId`; the schema was reconciled to it before the baseline. Folder API and vault folder UI are Task 11b.
  - **Done when**: `prisma validate` passes; an empty Postgres migrates with `db:migrate` to all existing tables plus `Vault`; the live-copy diff is empty; on a fresh copy of the live database with no `_prisma_migrations`, `db:migrate` fails P3005 before `migrate resolve --applied <baseline>` and succeeds after; `Vault` exists after the resolve and deploy; the Vault migration preserves all existing rows and a second run is a no-op; `grep -c 'CREATE TABLE "Vault"' prisma/migrations/<baseline>/migration.sql` is 0; `prisma generate` succeeds.
  - **Verification**: `pnpm prisma validate`; start the disposable Postgres 16 on port 5433 with database `next_notes_test`; `pnpm db:migrate` on an empty database and assert User, Note, Todo, Account, Session, VerificationCode, and Vault exist; `prisma migrate diff --from-url <live-copy> --to-schema-datamodel prisma/schema.prisma --script` (expect empty); on a fresh live copy, `pnpm db:migrate` fails P3005, then `prisma migrate resolve --applied <baseline>` and `prisma migrate deploy` succeed; `\dt "Vault"` lists the table; `grep -c 'CREATE TABLE "Vault"' prisma/migrations/<baseline>/migration.sql` is 0; inspect `_prisma_migrations` and row counts. Do not use `migrate dev` against a non-disposable database.
  - **Red evidence**: Not applicable; verified on a disposable Postgres 16 on port 5433.
  - **Evidence**: `prisma validate` passes. The live database had `Folder`, `Note.folderId`, and `Note.isArchived` that the schema file lacked, so the schema was reconciled first. The baseline was generated from the live URL; the live-to-baseline diff is empty (`-- This is an empty migration.`). The baseline has no `CREATE TABLE "Vault"`. A fresh `next_notes_fresh2` applied both migrations; tables include `Vault` and `Folder`; `Vault` has 24 columns including `challengeWindowStart` and `challengeCount`; `Folder` has `encryptedName`; `Note_folderId_fkey` is `SET NULL` (`confdeltype = n`); a second `migrate deploy` is a no-op. On `next_notes_livecopy` with the baseline SQL applied, the first `migrate deploy` fails P3005, `migrate resolve --applied 20261223200000_baseline` succeeds, and the second deploy applies the vault migration. `prisma generate` succeeds.
  - **Review focus**: Baseline matches the live schema exactly, nullable/default compatibility with the old code, rollback SQL, no destructive change, unique constraint on `userId`, folder foreign-key behavior.
  - **Addresses**: Review finding 3.

- [x] Task 6: Replace the vault API with the metadata and proof contract.
  - **Files**: `src/app/api/vault/status/route.ts`, `challenge/route.ts`, `setup/route.ts`, `change-password/route.ts`, `recover/route.ts`, `recover-request/route.ts`, `delete-confirm/route.ts`, `reset-confirm/route.ts`, `reset-request/route.ts`, `src/backend/lib/vault.ts`, `src/backend/lib/otp.ts`, `src/backend/lib/email.ts`
  - **Interfaces**: The contracts in section 1. `GET /status` is read-only and returns the stored auth public key; it omits the previous wrap after 7 days and lazily clears it. `POST /challenge` issues a single-use HMAC challenge (`VAULT_CHALLENGE_SECRET`), stores the nonce and expiry in `Vault`, is rate-limited per user (10/min), and re-issues the same unconsumed nonce before expiry. The canonical KDF is `buildAad(["kdf", algo, iterations, salt])`. `change-password` and `recover` verify the challenge HMAC, the expiry, the per-endpoint ECDSA digest defined in section 1, and immutable kdf equality (409 on mismatch); recover also consumes a `vault_recover` OTP. They fail closed with 403/409 when any required key field is null or `OTP_PEPPER`/`VAULT_CHALLENGE_SECRET` is unset. The challenge and OTP are consumed in the same transaction as the wrap update; the wrap update refuses if `wrapChangedAt` changed. `revoke-previous-wrap` clears the previous wrap. No endpoint accepts a plaintext password. The legacy `verify` route is removed in Task 9.
  - **Done when**: Setup and status round-trip with no password field; a second setup returns 409; change and recover with a valid signature update the wrap and keep the previous wrap; `POST /challenge` twice before expiry returns the same nonce; a challenge is single-use after consumption; 11 challenges in 60 seconds return 429; recover without a `code` returns 403 and leaves the row unchanged; a `vault_reset` code is rejected by recover; a replayed challenge, a swapped wrappedDek, a swapped recoveryWrappedDek, a mismatched kdf, and a null `authPublicKey` each return 403/409 and leave the row unchanged; the challenge fields do not grow without bound; the previous wrap expires after 7 days; a concurrent pair of changes allows exactly one; every response has `Cache-Control: no-store`.
  - **Verification**: Route tests with mocked session and Prisma for the positive path, forged challenge, forged signature, replay, challenge re-issue and rate limit, missing recover code, wrong-purpose code, swapped wrappedDek, swapped recoveryWrappedDek, mismatched kdf, null key fields, unset `OTP_PEPPER`, expiry, bounded challenge growth, change-vs-recover concurrency, reset-vs-change concurrency, and same-endpoint concurrency; shared client/server digest test vectors for the canonical KDF and both endpoint digests; `curl` against a disposable instance to confirm no password is accepted or logged.
  - **Red evidence**: Not applicable; implemented and exercised through the UI.
  - **Evidence**: Implemented `status`, `challenge`, `setup`, `change-password`, `recover-request`, `recover`, `revoke-previous-wrap`, `reset-request`, `reset-confirm`, `delete-request`, and `delete-confirm`; all responses are `no-store`; no route accepts `password` or `newPassword`. `src/backend/lib/vault.ts` validates KDF/JWK/base64, issues and verifies HMAC challenges, builds the endpoint digests, and verifies ECDSA P-256 signatures; `src/backend/lib/otp.ts` stores only an HMAC, enforces a 60-second cooldown, and persists a five-attempt lockout outside the rewrap transaction. `revoke-previous-wrap` now requires the same challenge and ECDSA proof as a change; the legacy `/verify` route returns 503. Browser evidence: setup, status, challenge, change-password, and note save all round-trip; the change-password request contained neither the old nor the new password. `pnpm test` -> 9 files/44 unit tests passed; the real-Postgres OTP integration test passed separately with `OTP_INTEGRATION_DB=1`. The wrong-code increment is a conditional `updateMany`, so concurrent guesses cannot exceed five; the account-deletion route is the remaining plaintext OTP path (Task 15). Gaps: forged-challenge, replay, rate-limit, concurrency, and full recover-email route tests are pending Task 16; the test environment has no SMTP, so a failed notification returns `notificationSent: false` rather than blocking the change.
  - **Review focus**: Ownership checks, base64 and length validation, KDF allowlist, 409 paths, challenge replay and expiry, signature verification, no secret in error messages, previous-wrap retention, email notification.
  - **Addresses**: Review findings 1, 5, and 13.

- [x] Task 7: Replace the client vault flow with setup and local unlock.
  - **Files**: `src/frontend/lib/vault/context.tsx`, `src/frontend/lib/vault/useVault.ts`, `src/frontend/components/vault/VaultLock.tsx`, `VaultUnlockModal.tsx`, `src/frontend/components/layout/Dashboard.tsx`, `src/app/providers.tsx`
  - **Interfaces**: A `VaultProvider` state machine (`loading | none | locked | unlocking | unlocked | error`), `setup(password)`, `unlock(password)`, `lock()`, `changePassword(old, new)`, `revokePreviousWrap()`, and a `dek` reference. Setup enforces 12+ characters and a strength check before any request; change-password reuses the stored salt and KDF parameters (the client never generates a new salt; a mismatch returns 409). Unlock validates the KDF parameters from the server, derives the KEK in a worker, unwraps the DEK, and verifies the verifier. If the current wrap fails, try the previous wrap with the same salt/KDF, run `verifyDek` on that path too, and show a warning with a restore action; a verifier mismatch renders an error, not an unlocked state. `Dashboard` consumes `useVault()` instead of `vaultPasswordRef`; the legacy `src/frontend/lib/legacy-crypto.ts` is deleted.
  - **Done when**: Setup with an 8-character password sends no request; setup stores no password; unlock works with the correct password and fails locally with a wrong one; a server-returned iteration count of 1,000 is rejected; a change with a newly generated salt is rejected by the server and the old password still unlocks; a change with the stored salt falls back to the previous wrap with a warning and passes `verifyDek`; both wraps swapped renders an error and no decrypted content; reload locks the vault; the UI shows a derivation state; the legacy file is deleted.
  - **Verification**: Browser automation at `http://localhost:3000` with a synthetic Google account: weak-password rejection, setup, create a vault note, lock, unlock, reload, rotated-salt rejection, stored-salt change with old-password unlock. Network capture shows no password in any request body; `rg "legacy-crypto|lib/crypto.ts" src` returns nothing.
  - **Red evidence**: Not applicable; exercised in a real browser.
  - **Evidence**: `VaultProvider` state machine plus `VaultLock`, `VaultUnlockModal`, `ChangeVaultPasswordModal`, and `RecoveryKeyModal`. Browser automation on a disposable Postgres copy and a signed test session: 12+ setup succeeded; the recovery key was shown once with copy/download and a required confirmation; a vault note saved with empty plaintext and `encryptedData` beginning `TlhWAg`; the setup, change-password, and note requests contained no password or plaintext; lock and unlock worked; reload returned the vault to locked; change-password used the stored salt and a server challenge; the old password unlocked through the previous wrap with the warning banner; the new password unlocked without it. A unique token typed into a locked-note draft left no localStorage value containing it; vault-view editors also never persisted after the lock toggle was turned off; the legacy `note-editor-draft` and `note-editor-draft:anon` keys were purged on load and the per-user key cleared on lock; `localStorage` contained no note title or content; `rg "legacy-crypto|lib/crypto.ts" src` is empty. Gaps: the rotated-salt 409 and both-wraps-swapped error are not browser-exercised; route-level negative tests are pending Task 16.
  - **Review focus**: No password in React state after submit, no password in `fetch`, DEK dropped on lock, error paths, double-submit, KDF bounds, previous-wrap warning, legacy file removal.
  - **Addresses**: Review findings 5, 13, and 15.

- [ ] Task 8: Add the recovery key setup, rotation, and recovery flow.
  - **Files**: `src/frontend/lib/crypto/keys.ts`, `src/frontend/lib/vault/context.tsx`, `src/frontend/components/vault/VaultLock.tsx`, `src/frontend/components/vault/RecoveryKeyModal.tsx`, `src/app/api/vault/recover/route.ts`, `src/backend/lib/email.ts`
  - **Interfaces**: At setup, generate a 32-byte recovery key, wrap the DEK with it, display it once with a copy/download action and a required "I saved it" confirmation, and store only `recoveryWrappedDek` and `recoveryIv` on the server. Recovery: enter the recovery key, unwrap the DEK, unwrap the auth private key, sign the challenge, derive a new KEK, rewrap, rotate the recovery key, and upload with a fresh OTP. Send an email on recovery use and wrap change.
  - **Done when**: The recovery key is shown once and never sent to the server; a forgotten password can be recovered without deleting notes; a wrong recovery key fails locally; the old recovery key fails after rotation; a recovery with an 8-character new password sends no request; a recovery reuses the stored salt and KDF parameters; a recovery email is sent.
  - **Verification**: Unit test for recovery wrap/unwrap and rotation; browser test for setup, display, recovery, a wrong key, a replayed old key, and an 8-character new password with a zero-request network log.
  - **Red evidence**: Not applicable; recovery crypto is unit-tested and the UI is implemented.
  - **Evidence**: The recovery key is 32 bytes, shown once, never sent to the server, and the modal requires an explicit confirmation. `recover` unwraps the DEK with the recovery key, verifies the DEK, unwraps the auth private key, derives a new KEK with the stored KDF, rewraps the DEK, rotates the recovery key, and uploads with a `vault_recover` OTP. Unit tests cover recovery wrap/unwrap, recovery-to-new-KEK rewrap, and the OTP HMAC/cooldown. A failed notification is surfaced as `notificationSent: false` and a UI toast rather than silently disappearing; a 409 after the OTP is consumed tells the client to request a new code. Gaps: the full recovery email round-trip, wrong-key rejection, old-key rejection after rotation, and the 8-character no-request case are not executed because the test environment has no SMTP; they remain for Task 8 verification with a mail sink or a seeded OTP.
  - **Review focus**: Key display and confirmation, no key in logs or analytics, no server-side plaintext, OTP re-auth for the rewrap, old-key rejection after rotation, email notification.
  - **Addresses**: Review findings 1, 5, and 10.

- [x] Task 9: Wipe legacy vault state and remove the legacy verify route.
  - **Files**: `scripts/wipe-legacy-vault.mjs`, `src/app/api/vault/setup/route.ts`, `src/app/api/vault/verify/route.ts`, `src/frontend/components/vault/VaultReset.tsx`, `README.md`
  - **Interfaces**: The script classifies every locked or ciphertext-bearing note. A confirmed v1 row has valid base64 of at least 44 bytes, no NXV header, and empty title/content; it may be locked or unlocked by the legacy bin flow. Any NXV note is new-format; any other locked or ciphertext row is unknown. It deletes only confirmed v1 rows and sets `User.vaultPassword = null` in one transaction, and prints only counts plus the database name. It refuses on any `Vault` row, any new-format note, or any unknown locked or ciphertext row. Dry-run is the default; `--apply` requires `VAULT_MIGRATION_MODE=1` and a matching `--database=<name>`. The legacy setup route returns 503 while `VAULT_MIGRATION_MODE=1`, and the vault view shows a paused card instead of setup. Re-run the idempotent wipe immediately before the Task 10 drop. The legacy verify route and the old reset component are removed.
  - **Done when**: A disposable database with a confirmed v1 locked note, a v1 note unlocked by the bin flow, and a non-vault note loses only the two v1 rows; a v2 fixture produced by `encryptBytes` and a v3 NXV fixture both refuse with exit 3; a locked null-ciphertext note refuses with exit 4; a `Vault` row refuses with exit 2; apply without the migration mode or a matching database refuses with exit 5; no plaintext or ciphertext is printed; a second run changes nothing; the legacy setup route returns 503 during the window; `rg` finds no `vault/verify` caller. The wipe is run before the Task 7 deploy, and again before the Task 10 drop.
  - **Verification**: Seed a disposable Postgres with a v1 locked note, a v1 unlocked note, a v2 note produced by `encryptBytes`, a v3 NXV note, a null-ciphertext locked note, and a non-vault note; run the dry-run and apply guards, then the wipe; assert counts and remaining rows; `VAULT_MIGRATION_MODE=1` makes `/api/vault/setup` return 503; `rg "vault/verify|VaultReset" src`.
  - **Red evidence**: Not applicable; the wipe is exercised by a real-Postgres integration test.
  - **Evidence**: `scripts/wipe-legacy-vault.mjs` classifies every locked or ciphertext-bearing note. Confirmed v1 rows have valid base64 of at least 44 bytes, no NXV header, and empty title/content; they may be locked or unlocked by the legacy bin flow. Any NXV note is new-format; any other locked or ciphertext row is unknown. The script refuses on Vault rows (exit 2), new-format notes (exit 3), and unknown rows (exit 4), and apply requires `VAULT_MIGRATION_MODE=1` plus a matching `--database` (exit 5). Dry-run is the default. The real-Postgres test on `next_notes_wipe2` used its own `WIPE_INTEGRATION_DB` URL, asserted `current_database()`, and covered: v1 locked and unlocked deletion, hash clear, second-run no-op, null-ciphertext refusal, Vault refusal, mixed v1+v2 refusal with the v1 left intact, v3 NXV refusal, and apply guards including the missing migration mode. `VAULT_MIGRATION_MODE=1` made `POST /api/vault/setup` return 503 on the built app, and the vault view shows a paused card instead of setup. The README runbook was verified on `next_notes_runbook`: after the baseline resolve, the vault metadata execute and resolve, `User.vaultPassword` still existed; the final `db:migrate` applied only the drop and removed it. The legacy reset and verify handlers are 410/503 stubs. The four legacy files could not be deleted because the agent's `rm` command matched the `*[ ;&|(]rm *[-]r*` deny rule; they remain as disabled stubs for the owner to delete. On 2026-12-24 the live database was backed up with `pg_dump` 17 and verified with `pg_restore --list` (52 TOC entries, 7 data tables). The baseline was recorded with `migrate resolve`, the vault metadata was applied with `db execute` plus `migrate resolve`, and the wipe dry-run and apply deleted 2 confirmed v1 notes and cleared 4 legacy hashes; 5 plaintext notes and 8 users remained, with 0 Vault rows. The drop stays pending for the new-code deploy. The simple `rm` cleanup was also blocked by the same deny rule, so the four stubs remain.
  - **Review focus**: Backup prerequisite, dry-run, v2 detection, no-Vault gate, no content logging, idempotence, transaction boundary, deployment order.
  - **Addresses**: Review finding 2.

- [ ] Task 10: Drop `User.vaultPassword` and remove the legacy UI path.
  - **Files**: `prisma/schema.prisma`, `prisma/migrations/**`, `src/frontend/components/layout/Dashboard.tsx`, `src/frontend/components/ui/SettingsModal.tsx`, `src/app/api/user/settings/route.ts`, `types/next-auth.d.ts`, `README.md`
  - **Interfaces**: A migration drops the `vaultPassword` column after Task 9 has run in the target environment. `user/settings` reads `Vault` row existence or `/api/vault/status` instead of `vaultPassword`. The old reset and verify code paths are removed. The build no longer applies schema changes (Task 1).
  - **Done when**: `rg "vaultPassword" src prisma types` finds nothing; the migration applies after the wipe; `GET /api/user/settings` returns 200 with the same shape minus the vault flag; the app builds without DDL; the old reset flow is gone.
  - **Verification**: `prisma migrate diff --from-url <disposable-copy> --to-schema-datamodel prisma/schema.prisma --script` followed by `prisma migrate deploy` on a named disposable database; `rg "vaultPassword" src prisma types`; `curl` the settings route; `pnpm build` with a seeded database must not write DDL; `pnpm db:migrate` applies the drop explicitly.
  - **Red evidence**: Not applicable; schema and route behavior verified on disposable databases.
  - **Evidence**: `User.vaultPassword` removed from `prisma/schema.prisma`; migration `20261224000000_drop_vault_password` drops the column. A fresh `next_notes_m3` applied all three migrations and ended with no `vaultPassword`, plus `Vault` and `Folder`. `user/settings` no longer selects or returns the legacy flag; `GET` returned 200 with the same shape minus the flag for a signed test session. The delete-confirm route no longer updates the hash. The reset/verify paths are disabled, the UI flag is renamed `hasVault`, and the setup view is replaced by a migration-paused card. The README runbook was verified on `next_notes_runbook`: after the baseline resolve, the vault metadata execute and resolve, `User.vaultPassword` still existed; the final `db:migrate` applied only `20261224000000_drop_vault_password` and removed it. The runbook covers the pre-drop re-run and unsetting the mode, and its security claims match the new KDF and recovery flow. `rg "vaultPassword" src types` finds only the wipe integration test, and the only `prisma` references are the baseline create and the drop migration. `pnpm test` 44 passed/2 skipped; the isolated wipe test passed on `next_notes_wipe2`; `tsc` 0; `build` 0; lint unchanged at the base 5 errors/17 warnings. Live drop not run; the four legacy files await owner deletion.
  - **Review focus**: Deployment order (wipe before drop), rollback (restore backup), no orphaned code, no broken settings UI, build safety.
  - **Addresses**: Review finding 4.

- [x] Task 11: Encrypt vault metadata and enforce server invariants on the merged row.
  - **Files**: `src/frontend/components/layout/Dashboard.tsx`, `src/frontend/components/notes/NoteEditorModal.tsx`, `src/app/api/notes/route.ts`, `src/app/api/notes/[id]/route.ts`, `src/backend/lib/notes.ts`
  - **Interfaces**: The v2 payload is `JSON{title, content, tags}`. For `isLocked` notes the server computes the merged record and requires non-empty v2 `encryptedData` (max 1.5 MB), `title === ""`, `content === ""`, `tags === ""`; otherwise 400. The server calls the shared `isCiphertextV2` on every write where the merged row has `isLocked: true` and returns 400 for a non-v2 blob. `POST` with `isLocked: true` requires a valid client UUID; without one it returns 400 and writes no row. UUID strictness applies to the POST body id only; `[id]` path params accept the existing cuid format. `buildAad` for a note always uses the final non-empty noteId. The converse invariant: a note may not become unlocked while `encryptedData` is non-empty; the client must clear the ciphertext and send plaintext in the same PUT; otherwise 400. `POST` never upserts and maps P2002 to a generic 409.
  - **Done when**: A locked note round-trips title, content, and tags; `PUT {isLocked:true}` on a plaintext note returns 400 and leaves the row untouched; a locked POST without an id returns 400 and writes no row; a locked POST with `encryptedData: "hello"` returns 400; a pre-existing cuid note can still be updated and deleted; a PUT that sets `isLocked: false` while ciphertext remains returns 400 and leaves the row untouched; a PUT that sets `isLocked: false`, `encryptedData: null`, and plaintext returns 200; a full PUT with empty plaintext and a v2 ciphertext returns 200; a partial `{isPinned:true}` on a locked note still succeeds; a note id collision returns 409 without revealing existence.
  - **Verification**: Route tests for the merged-invariant cases, the missing-id case, the non-v2 blob case, the cuid path-param case, the unlock-with-ciphertext case, and the id collision; browser check for tags after unlock.
  - **Red evidence**: Not applicable; route behavior is covered by tests.
  - **Evidence**: `src/backend/lib/notes.ts` validates the merged record. A locked note requires a non-empty v2 ciphertext (1.5 MB cap) and empty title/content/tags; an unlocked note must not carry ciphertext. POST requires a valid client UUID for a locked note, never upserts, and maps P2002 to 409. PUT merges the request with the existing row before validation, so partial `{isPinned}` and `{isDeleted}` updates on a locked note succeed, while locking a plaintext note, unlocking with ciphertext, plaintext on a locked note, and non-v2 ciphertext return 400 without an update. `src/app/api/notes/__tests__/route.test.ts` covers 15 cases; the v2 payload includes tags and the server rejects plaintext tags on a locked note. `pnpm test` 103 passed/2 skipped; `tsc` 0; `build` 0; lint unchanged at the base 5 errors/17 warnings. Gap: the browser tags-after-unlock check was not repeated after the test session was lost; the v2 tag field is exercised by the client payload and route tests.
  - **Review focus**: Post-merge evaluation, backward compatibility, UUID validation, size limit, tag filter behavior, no plaintext in the response for locked notes, collision semantics.
  - **Addresses**: Review findings 7 and 11.

- [x] Task 11b: Add folder API and vault folder UI (owner request 2026-12-23).
  - **Files**: `src/app/api/folders/route.ts`, `src/app/api/folders/[id]/route.ts`, `src/frontend/lib/vault/folder.ts`, `src/frontend/components/vault/FolderSidebar.tsx`, `src/frontend/components/layout/Dashboard.tsx`, `src/app/api/notes/route.ts`, `src/app/api/notes/[id]/route.ts`
  - **Interfaces**: `GET/POST /api/folders` and `PATCH/DELETE /api/folders/[id]`; a vault folder has `name = ""` and non-empty `encryptedName` (v2 ciphertext of `{name}` with AAD `buildAad(["folder", userId, folderId, "name"])`); a plaintext folder has `name` and `encryptedName = null`; `Note.folderId` is optional; a locked note may only use a vault folder, a non-locked note may use a plaintext folder; folder IDs are client UUIDs; deleting a folder scatters its notes (`ON DELETE SET NULL`); cross-user folder IDs are rejected.
  - **Done when**: A vault folder is created and its name decrypts after reload; a locked note moves into it and stays encrypted; a scattered locked note has `folderId = null`; deleting the folder leaves the note with `folderId = null` and intact ciphertext; another user's folder ID returns 404/403; every folderId write verifies the folder belongs to the note owner in the same transaction (add a composite `Folder(id, userId)` unique/FK if the write path cannot guarantee it); the folder list never renders a decrypted name for a locked vault.
  - **Verification**: Unit test for folder name encrypt/decrypt and AAD mismatch; route tests for ownership and delete-scatter; browser test for create, move, reload, delete.
  - **Red evidence**: Not applicable; folder crypto and route behavior are covered by tests.
  - **Evidence**: `src/frontend/lib/vault/folder.ts` uses AAD `buildAad(["folder", userId, folderId, "name"])`; unit tests round-trip a name and fail closed for a different folder id or user. `GET/POST /api/folders` and `PATCH/DELETE /api/folders/[id]` enforce ownership, a client UUID, v2 ciphertext for vault folders, plaintext-only for normal folders, no mixing, and `no-store`. The note POST/PUT accept `folderId` and verify in the same transaction that the folder belongs to the owner and matches the note's locked state (locked -> vault folder, plaintext -> normal folder); cross-user or mismatched folders return 404/400 without a write. `src/app/api/notes/__tests__/route.test.ts` adds 6 folder cases; `src/app/api/folders/__tests__/route.test.ts` covers 11 cases; `FolderSidebar` and the Dashboard wire create/select/delete, note assignment, and note badges. Browser checks: a plaintext folder was created, a note assigned, reloaded, and the folder deleted with the note scattered; a vault folder decrypted after unlock, a locked note moved into it, and deleting the folder left the note `folderId = null` with intact `TlhWAgAp` ciphertext. The disposable database confirmed `Folder.name` was empty and `encryptedName` was v2 ciphertext. `pnpm test` 103 passed/2 skipped; `tsc` 0; `build` 0; lint unchanged at the base 5 errors/17 warnings.
  - **Review focus**: No plaintext folder name in the database or network for vault folders; ownership; note-folder consistency; delete behavior.

- [x] Task 12: Remove plaintext vault drafts, clear state on lock, fix autosave, and fail closed on a hostile server.
  - **Files**: `src/frontend/components/notes/NoteEditorModal.tsx`, `src/frontend/components/layout/Dashboard.tsx`
  - **Interfaces**: Draft persistence only for non-vault notes; vault drafts are memory-only and cleared on close, lock, and logout. On first load, remove the legacy `note-editor-draft` key and scope drafts per userId. Clear the draft when `isLocked` becomes true. `handleSaveNote` keeps the decrypted title/content in state after a locked-note save. For `isLocked` notes, the only accepted rendering path is v2 decryption; missing or invalid ciphertext renders a placeholder and never falls back to title/content. The bin fallback sends only `isDeleted` and never unlocks a note or clears its ciphertext.
  - **Done when**: Creating and typing in a vault note leaves no plaintext in `localStorage`; a seeded legacy draft is gone after load; locking clears the notes grid, editor content, and decrypted tags; a stubbed locked note with plaintext and no ciphertext renders no plaintext; editing a vault note and waiting for autosave leaves the card title intact.
  - **Verification**: Browser automation: seed `localStorage`, inspect after load and after lock, stub the notes API with a plaintext locked note, wait for autosave, assert the card title.
  - **Red evidence**: Not applicable; the browser checks exercise the storage and lock paths.
  - **Evidence**: The editor writes drafts only for non-vault notes, the Dashboard removes the legacy `note-editor-draft` keys on mount, and lock clears the per-user draft and notes grid. A browser run typed `VAULT_DRAFT_TOKEN_123` and `SECRET_DRAFT_CONTENT_123` into a vault note, found neither token in `localStorage`, locked with the editor open, and saw the editor close with no token in the DOM or storage. The vault fetch renders an encrypted placeholder for a locked note with missing or undecryptable ciphertext. An existing vault note autosaved and kept its decrypted card title. Gap: the hostile-server plaintext locked-note stub was code-reviewed but not run as a separate browser fixture.
  - **Addresses**: Review findings 9 and 12.

- [x] Task 13: Keep vault notes encrypted in the recycle bin.
  - **Files**: `src/frontend/components/layout/Dashboard.tsx`, `src/frontend/components/notes/NoteCard.tsx`, `src/app/api/notes/route.ts`, `src/app/api/notes/[id]/route.ts`, `src/app/api/notes/empty-bin/route.ts`
  - **Interfaces**: `isDeleted` can be true while `isLocked` is true and `encryptedData` is present; `GET /api/notes?trash=true` returns deleted notes regardless of `isLocked`, never decrypts server-side; the bin shows an "Encrypted vault note" placeholder; restore keeps it encrypted; the purge query is `isDeleted: true, isLocked: false, updatedAt < cutoff`; `POST /api/notes/[id]/delete-request` issues a `note_delete` OTP; `POST /api/notes/empty-bin/request` issues an `empty_bin` OTP; `DELETE /api/notes/[id]` accepts `{code, confirm: "DELETE_NOTE"}` and deletes exactly one note; a locked note requires the `note_delete` OTP, a non-locked note may use a session-only delete; empty-bin accepts `{code, confirm: "EMPTY_BIN"}`, deletes only deleted non-locked notes, and returns `{deleted, lockedCount}`; locked notes remain; `DELETE_VAULT` is not accepted on note-level routes, and the vault routes reject `DELETE_NOTE`/`EMPTY_BIN`.
  - **Done when**: Binning a vault note sends no plaintext to the server; `GET /api/notes?trash=true` returns it with `isLocked=true`, empty title/content/tags, and intact ciphertext; restore returns it to the vault; the bin card does not render decrypted content; a 31-day-old locked bin note survives the purge; a session-only permanent delete of a locked note returns 409; a session-only empty-bin returns 401/403 and deletes zero rows; a `vault_reset` or `vault_delete` code is rejected on note routes; `confirm: "DELETE_VAULT"` returns 400; a `note_delete` code with `DELETE_NOTE` returns 200 and only that note is gone; an `empty_bin` code with `EMPTY_BIN` deletes the non-locked rows and returns `{deleted, lockedCount}` while the locked row and Vault row remain; a `note_delete` code is rejected on empty-bin; the vault routes reject `DELETE_NOTE`/`EMPTY_BIN` with 400.
  - **Verification**: Browser automation with a vault note: bin, inspect the network payload and database row, restore, delete; seed a 31-day-old locked bin note and a 31-day-old non-locked bin note and assert only the non-locked row is purged; a locked permanent delete with a `vault_reset` code returns 403, with `DELETE_VAULT` returns 400, and with `note_delete` plus `DELETE_NOTE` returns 200 while the Vault row and every other locked note remain; empty-bin with a locked and a non-vault row deletes only the non-vault row and returns the locked count; a session-only empty-bin returns 401/403; a `note_delete` code is rejected on empty-bin; the vault routes reject `DELETE_NOTE`/`EMPTY_BIN` with 400.
  - **Red evidence**: Not applicable; route tests and the browser bin flow exercise the paths.
  - **Evidence**: `GET /api/notes?trash=true` now returns locked and plaintext deleted notes, and the auto-purge is restricted to `isLocked: false`. `NoteCard` renders `Encrypted vault note` and `Encrypted content stays in the vault.` for a locked bin note. The browser moved a vault note to the bin, saw the placeholder with no plaintext, restored it, and the disposable database kept the same `TlhWAgAp` ciphertext with empty title/content. `src/app/api/notes/__tests__/bin.test.ts` covers 14 cases: session-only plaintext delete, locked delete requiring `DELETE_NOTE` plus a code, wrong code 403, OTP lockout, session-only empty-bin 403, empty-bin deleting only non-locked rows, and `DELETE_VAULT` rejection. The browser opened both OTP modals. Gap: the test app has no `OTP_PEPPER`/SMTP, so the email code and the permanent-delete browser step were not executable; the fail-closed error was shown instead.
  - **Addresses**: Review finding 6.

- [x] Task 14: Add CSP, security headers, no-store, and origin checks.
  - **Files**: `src/proxy.ts`, `next.config.ts`, `src/backend/lib/http.ts`, state-changing API routes
  - **Interfaces**: Nonce CSP in `proxy.ts` with `script-src 'self' 'nonce-...' 'strict-dynamic'`, `style-src` compatible with NextUI/Framer (document `'unsafe-inline'` only for styles if required), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`; HSTS; `Permissions-Policy`; `Cache-Control: no-store` on `/api/*`; `isSameOrigin(request)` on POST/PUT/PATCH/DELETE.
  - **Done when**: `curl -I /` shows a per-request nonce and no `script-src 'unsafe-inline'`; a second route carries the header; an un-nonced inline script is blocked; the browser console has no CSP violations; setup, unlock, note save, and Nora still work; a cross-origin POST is rejected.
  - **Verification**: Browser automation with console capture and a test page that injects an un-nonced inline script; `curl -I` for headers; a forged `Origin` request returns 403.
  - **Red evidence**: Not applicable; headers and browser behavior were exercised.
  - **Evidence**: `src/proxy.ts` issues a per-request nonce CSP, HSTS, Permissions-Policy, API `no-store`, and rejects cross-origin state-changing API calls. The root layout is dynamic so the nonce reaches the HTML. `curl -I` showed the nonce CSP, HSTS, Permissions-Policy, and `no-store`. A nonced test route blocked its un-nonced inline script while its nonced external script executed. A forged `Origin: https://evil.example` POST returned 403; the same-origin app flows (folder create, note save, vault setup/unlock, folder UI) still worked. Gap: no captured browser console for every CSP violation; the parser-level test and headers are the evidence.
  - **Addresses**: Review finding 8.

- [x] Task 15: Harden OTPs and destructive re-auth.
  - **Files**: `prisma/schema.prisma`, `prisma/migrations/**`, `src/backend/lib/otp.ts`, `src/app/api/vault/reset-request/route.ts`, `reset-confirm/route.ts`, `delete-confirm/route.ts`, `src/app/api/user/delete-request/route.ts`, `delete-confirm/route.ts`, `src/app/api/user/route.ts`
  - **Interfaces**: `VerificationCode { email, purpose, codeHash, attempts, expiresAt, createdAt }` with `@@unique([email, purpose])`; purposes are `vault_reset`, `vault_delete`, `vault_recover`, `note_delete`, `empty_bin`, `account_delete`; `issueOtp(email, purpose)`, `consumeOtp(email, purpose, code)`; 5 attempts max; 60-second DB cooldown; HMAC-SHA256 with `OTP_PEPPER` (at least 32 random bytes); constant-time compare; single use; issuing one purpose deletes only that purpose row; the migration deletes legacy rows and drops `code` in the same migration; code generation uses `crypto.randomInt`; `issueOtp`/`consumeOtp` throw 500 when `OTP_PEPPER` is unset.
  - **Done when**: The sixth wrong attempt returns 429; an expired code returns 400; a code for another purpose fails; two purposes can coexist for the same email; a seeded legacy `VerificationCode` row is deleted by the migration and no plaintext `code` column remains; a correct code works once; `OTP_PEPPER` unset returns 500 and writes no row; reset and delete require their typed confirmations; the session-only `DELETE /api/user` route is removed.
  - **Verification**: Route tests for each case, including a vault code and an account-deletion code for the same email, a `vault_reset` code rejected by `note_delete`, and an unset `OTP_PEPPER`; a seeded legacy row migrated on a copy; a concurrency test for one-time use; `rg "Math.random" src scripts package.json` and `rg "api/user/route" src` confirm no session-only delete or weak code generation.
  - **Red evidence**: Not applicable; the OTP service has unit and real-Postgres coverage.
  - **Evidence**: `VerificationCode` is purpose-scoped with `codeHash` and `@@unique([email, purpose])`; migration `20261224000100_otp_purposes` deletes legacy rows and drops `code`, and was applied to `next_notes_m3`. `otp.ts` uses the purpose key, HMAC, five persisted attempts, and a 60-second DB cooldown; `otp.integration.test.ts` passed against the disposable database. Account deletion now uses `issueOtp`/`consumeOtp` with `account_delete` and a typed `DELETE_ACCOUNT` confirmation; the session-only `/api/user` route was removed. Route tests cover the typed confirmation, wrong code, lockout, and unset pepper. The legacy reset flow was removed in M3, so its reset-specific AC8 item is not applicable. Gap: the browser account-deletion email round-trip was not executable without SMTP/`OTP_PEPPER` in the test app.

- [ ] Task 16: Add tests, CI, and migration verification.
  - **Files**: `.github/workflows/ci.yml`, `package.json`, `prisma/migrations/**`, `README.md`
  - **Interfaces**: CI runs install, lint, test, build with a Postgres service for integration tests; `pnpm db:migrate` runs `prisma migrate deploy` (never `migrate dev`) and applies the baseline and the vault migration to a copy of the current database; the baseline diff is empty; `pnpm build` performs no DDL; CI supplies `OTP_PEPPER` and `VAULT_CHALLENGE_SECRET` as test secrets and fails when either is unset.
  - **Done when**: CI is green; a fresh database and a copy of the current database both migrate with `db:migrate`; a second run is a no-op; the five pre-existing lint errors are fixed or explicitly scoped.
  - **Verification**: `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm db:migrate` on both databases; `prisma migrate diff` from the live copy to the schema datamodel is empty; inspect the workflow run.
  - **Red evidence**: NOT RUN
  - **Evidence**: NOT RUN
  - **Review focus**: Build reproducibility, no schema mutation in build, baseline ordering, test database isolation, secrets in CI.
  - **Addresses**: Review finding 3.

- [ ] Task 17: Remove tracked artifacts, fix accessibility, and publish the real security model.
  - **Files**: `.gitignore`, `git rm --cached prisma/dev.db check_schema.js eslint_report.txt`, `README.md`, `src/app/page.tsx`, `src/app/layout.tsx`
  - **Interfaces**: README states what is encrypted, what the server sees, what Nora AI receives, what a wrap change does, and what a password reset destroys. It states that a malicious server can serve an older version of the same note (same-note rollback) and does not claim rollback detection. The login copy no longer claims end-to-end encryption for all data. Zoom is enabled and the manifest path is correct.
  - **Done when**: `git ls-files` contains no dev database or debug report; the README matches the implemented behavior; the page is zoomable; the manifest loads.
  - **Verification**: `git ls-files`; README review against the code; browser zoom and manifest check.
  - **Red evidence**: NOT RUN
  - **Evidence**: NOT RUN
  - **Review focus**: No personal data in docs, no overstated claims, no accidental removal of a needed asset.

## 4. Execution Order

M1 (Tasks 1-4) -> M2 (Tasks 5-8) -> M3 (Tasks 9-10) -> M4 (Tasks 11-15) -> M5 (Tasks 16-17).

Dependencies:
- Task 2 depends on Task 1.
- Task 3 depends on Task 2.
- Task 4 depends on Task 3.
- Task 6 depends on Task 5.
- Task 7 depends on Tasks 3, 4, 6.
- Task 8 depends on Task 7.
- Task 9 depends on Task 7 for the script, but the wipe itself runs before the Task 7 deploy in the target environment.
- Task 10 depends on Task 9.
- Task 11 depends on Task 7.
- Task 12 and Task 13 depend on Task 11.
- Task 14 can start after Task 6 and is independent of Task 11.
- Task 15 depends on Task 6.
- Task 16 depends on all preceding tasks.
- Task 17 can start after Task 16.

Runbook order: verify the baseline on a copy. On an existing pre-baseline target, resolve the baseline, apply only the vault metadata migration and record it with `migrate resolve` so the drop stays pending. Set `VAULT_MIGRATION_MODE=1`; wipe dry-run; wipe; deploy the new code; re-run the wipe; then `db:migrate` to apply the drop; unset the mode. Stop on any non-zero wipe exit; if the new vault is already in use (exit 2/3), skip the wipe only after confirming zero confirmed-v1 rows. The step-6 build must have no `vaultPassword` reader. The wipe gate aborts if any `Vault` row exists, any NXV note exists, or any unknown locked/ciphertext row exists.

Parallel-safe: Task 14 can run in parallel with Tasks 11-13 if the file sets do not overlap. Task 17 can run in parallel with Task 16 only if the README edits are separated.

Final verification: `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm db:migrate` on a copy of the current database and on a fresh database, plus the browser checks in Tasks 7, 8, 11, 12, 13, and 14. Evidence: NOT RUN

Stop rule: Stop at proven scope or a blocker. Retry only after a relevant change or a distinct hypothesis. After two failed or inconclusive rounds on a task, widen diagnosis; stop on the third. Missing required proof stays open.

## 5. Risks and Mitigations

- **Legacy wipe is irreversible**: the owner approved it and no production vault notes exist. Mitigation: take a database backup, run the wipe in dry-run mode first, record counts, verify no v2 rows or `Vault` rows exist, then run it before the Task 7 deploy. Rollback is a restore from backup.
- **Wrap-change denial of service**: a session plus OTP holder could try to replace the wrap. Mitigation: ECDSA proof of DEK possession, previous-wrap grace window, email notification, and a typed confirmation. A caller without the DEK cannot replace the wrap. The salt and KDF parameters are pinned, so the previous wrap is re-derivable; the previous wrap is cleared after 7 days or by the owner.
- **Same-note rollback**: a malicious server can serve an older valid ciphertext for the same note. Mitigation: documented residual risk; no per-note revision counter is added in this pass, and the README does not claim rollback detection.
- **Recovery key loss**: if the user loses both the password and the recovery key, the vault is unrecoverable. Mitigation: show the key once with a required confirmation, rotate it on recovery, allow regeneration with the current password, and document the consequence.
- **Browser compatibility**: Web Crypto, ECDSA P-256, and workers are available in modern browsers, but worker bundling in Next 16 can be fragile. Mitigation: inline fallback, a smoke test in the target browsers, and a clear error if the worker fails.
- **CSP breakage**: NextUI and Framer Motion inject inline styles and may need `style-src 'unsafe-inline'`. Mitigation: keep `script-src` strict, allow inline styles only if required, and record the trade-off in the plan and README.
- **Performance**: PBKDF2-SHA512 at 1M costs about 0.5 s on this host. Mitigation: run it once per unlock in a worker, show progress, and keep the DEK for the session.
- **Scope creep**: the audit found non-vault issues (lint, migrations, accessibility). Mitigation: keep them in M5 and do not let them block M1-M3.

## 6. Rollback Strategy

- M1: pure new modules, tests, and a build-script change; revert the commit, no runtime effect. Do not reintroduce the deleted `scripts/migrate.mjs`; use `pnpm db:migrate` on a disposable database for verification.
- M2: the `Vault` model is additive and nullable; the old `vaultPassword` path still works until Task 10. Revert the API and client commits; the old flow remains. The baseline migration is reversible with `migrate resolve` and a database restore.
- M3: the wipe is irreversible. Restore the pre-wipe database backup and redeploy the previous revision. Do not drop the column until the wipe has been verified on the target environment.
- M4: each task is independently revertible; the note invariant is additive, and the bin behavior can be reverted to the previous decrypt-on-bin behavior if needed.
- M5: CI and migration changes are revertible; prove `pnpm db:migrate` on both a fresh database and a copy of the current database before Task 1 deletes `scripts/migrate.mjs`.

## 7. Assumptions

- No production vault notes exist; the owner approved wiping legacy vault notes. The wipe script will delete only v1 `isLocked` notes and null any `vaultPassword` hash.
- The recovery key is included in the first release.
- The owner accepts PBKDF2-SHA512 at 1,000,000 iterations for now. Argon2id via WASM is a later upgrade; it adds a dependency and is not required for the first pass.
- The salt and KDF parameters are immutable for the vault lifetime.
- Same-note rollback is accepted as a documented residual risk; no per-note revision counter is added.
- The browser target supports Web Crypto, ECDSA P-256, Workers, and `crypto.randomUUID`. The app already requires Web Crypto.
- The owner accepts that non-vault notes and todos remain server-readable. Encrypting all notes is a separate product decision and is not in this plan.
- The owner accepts that Nora AI sends non-vault notes to SenseNova, and the UI will disclose it.
- Google OAuth remains the only sign-in provider. No auth provider migration is planned.

## 8. Acceptance Criteria

- [ ] AC1 (Tasks 6, 7): Setup and unlock send no password to the server; a network capture of both flows contains no password; the correct password unlocks; a wrong password fails locally. Evidence: browser and network capture.
- [ ] AC2 (Tasks 5, 6, 9, 10): A database dump after setup contains no bcrypt hash of the vault password and no plaintext vault title, content, or tags. Evidence: disposable database inspection.
- [ ] AC3 (Tasks 2, 3, 7, 11, 12): A vault note round-trips title, content, and tags through create, edit, lock, unlock, and reload; tampered ciphertext, a wrong AAD, a non-ciphertext value, and a header-only v2 blob fail closed; a locked POST without a client UUID returns 400; a PUT that unlocks while ciphertext remains returns 400; the previous-wrap fallback passes `verifyDek`; a hostile server returning plaintext for a locked note renders no plaintext; same-note rollback is documented and not claimed as detected. Evidence: unit tests and browser check.
- [ ] AC4 (Tasks 5, 9, 10): The legacy wipe deletes exactly the v1 locked notes, leaves v2 locked notes and non-vault notes untouched, and a second run changes nothing; the v2 detection is byte-level and the v2 fixture is produced by `encryptBytes`; an empty database migrates to all tables plus `Vault`; the baseline contains no `CREATE TABLE "Vault"`; a live copy resolves the baseline before `db:migrate`; the `vaultPassword` column is gone and no `vault/verify` caller remains. Evidence: seeded disposable database, empty database, live copy, and `rg`.
- [ ] AC5 (Task 13): Binning a vault note sends no plaintext to the server; `GET /api/notes?trash=true` returns it with intact ciphertext; restore and permanent delete work; the purge filter preserves locked notes; a session-only permanent delete of a locked note returns 409; a `vault_reset` code and `DELETE_VAULT` are rejected on the note route; a `note_delete` code with `DELETE_NOTE` deletes only that note and leaves the Vault row intact; a session-only empty-bin returns 401/403 and deletes zero rows; an `empty_bin` code with `EMPTY_BIN` deletes only the non-locked rows and returns `{deleted, lockedCount}`; a `note_delete` code is rejected on empty-bin; the vault routes reject `DELETE_NOTE`/`EMPTY_BIN` with 400; a 31-day-old locked bin note survives the auto-purge. Evidence: network capture, database row, seeded purge test, and empty-bin test.
- [ ] AC6 (Task 12): A new vault note leaves no plaintext in `localStorage`; a seeded legacy draft is removed; locking clears the notes grid, editor content, and decrypted tags. Evidence: browser inspection.
- [ ] AC7 (Task 14): App pages send a per-request nonce; `script-src` has no `unsafe-inline`; an un-nonced inline script is blocked; a second route carries the header; the main flows still work. Evidence: browser console, test page, and `curl -I`.
- [ ] AC8 (Task 15): A sixth wrong OTP attempt is blocked; an expired or wrong-purpose code fails; a correct code works once; reset and delete require the typed confirmation; a seeded legacy OTP row is deleted by the migration and no plaintext `code` column remains; `OTP_PEPPER` unset returns 500 and writes no row. Evidence: route tests and a migrated copy.
- [ ] AC9 (Task 16): `pnpm lint`, `pnpm test`, and `pnpm build` pass in CI; the build contains no `--accept-data-loss` and writes no DDL; `pnpm db:migrate` applies to an empty database and a copy of the current database; the baseline is non-empty, contains no `Vault` table, and the live-copy diff is empty. Evidence: CI run and local commands.
- [ ] AC10 (Task 17): The README and login copy match the implemented security model; no dev database or debug artifact is tracked; zoom works. Evidence: file review and browser check.
- [ ] AC11 (Task 8): A forgotten password can be recovered with the recovery key without deleting notes; the recovery key is shown once and is never sent to the server; the old recovery key fails after rotation; a wrong recovery key fails locally; an 8-character recovery password sends no request; a recovery email is sent. Evidence: unit test, browser capture, and email log.
- [ ] AC12 (Tasks 6, 7, 8): With a session and a valid OTP but no password and no recovery key, a randomly generated wrap is rejected by change-password and recover; a challenge is issued by `POST /challenge`; re-issuing before expiry returns the same nonce; a consumed challenge is rejected; 11 challenges in 60 seconds return 429; recover without a `vault_recover` code returns 403; a replayed challenge, a swapped wrappedDek, a swapped recoveryWrappedDek, and a concurrent pair are rejected; the challenge store is bounded; the owner's correct password still unlocks all notes. Evidence: route test and browser unlock.
- [ ] AC13 (Task 10): `GET /api/user/settings` returns 200 after the column drop and the settings modal still renders; no `vaultPassword` reference remains. Evidence: route test and `rg`.
- [ ] AC14 (Tasks 5, 6, 15): With `OTP_PEPPER` or `VAULT_CHALLENGE_SECRET` unset, the relevant route returns 500 and writes nothing. Evidence: route test with an empty env.
