# Security Master Plan Review 3: Zero-Knowledge Hardening

Date: 2026-12-23
Plan: `docs/plans/zero-knowledge-hardening-plan.md` (Revision 3)
Previous reviews: `security-master-2026-12-23-plan-review.md`, `security-master-2026-12-23-plan-review-2.md`
Repository revision: `7b2b840`
Reviewer: independent plan-level review (fresh context, read-only)
Verdict: **CHANGES REQUIRED**

## Summary

All three High findings from Review 2 are corrected: `isCiphertextV2` now base64-decodes and compares the first four bytes to `4E 58 56 02` (the reviewer verified that `4E 58 56 02` is exactly base64 `TlhWAg==`), the client UUID is mandatory for locked POSTs, and the salt/KDF are pinned with 409 on mismatch. No new Critical issue was found. One new High release-blocking defect remains: the baseline migration is generated from an empty diff, so a fresh database gets no schema.

## Blocking finding

| # | Severity | Task | Finding | Minimum correction | Negative check |
|:--|:--|:--|:--|:--|:--|
| 1 | High | Task 5, Task 16, AC9, Section 4 | The baseline is generated from `--from-url <live-copy>` to the schema, which is empty by definition. A fresh or CI database applies an empty baseline and the Vault migration, and ends with no User, Note, Todo, Account, Session, or VerificationCode tables. The target database also has no `_prisma_migrations`, so the first `db:migrate` fails P3005 before Task 7 can deploy. | Generate the baseline with `prisma migrate diff --from-empty --to-schema-datamodel` (full current schema, including `vaultPassword`); keep the live-copy diff as an empty verification only; on the target, `migrate resolve --applied <baseline>` then `migrate deploy` before Task 7. | Empty Postgres: `pnpm db:migrate` creates all tables plus Vault. A baseline with only Vault fails. A fresh live copy: `db:migrate` fails P3005, then succeeds after resolve. |

## Non-blocking findings

| # | Severity | Task | Finding | Correction |
|:--|:--|:--|:--|:--|
| 2 | Medium | Task 5/6 | The single-use challenge has no storage; a stateless HMAC is replayable, and an in-memory store is per-instance. | Add `Vault.challengeNonce`/`challengeExpiresAt`; overwrite on each status call; consume atomically; rate-limit issuance; test replay and bounded growth. |
| 3 | Medium | Task 13 | The purge query has no `isLocked` filter. | Use `isDeleted: true, isLocked: false, updatedAt < cutoff`. |
| 4 | Medium | Task 13 | Permanent delete of a locked bin note needs only a session. | Return 409 and require the OTP plus `DELETE_VAULT`; keep session-only delete for non-locked notes. |
| 5 | Medium | Task 15 | The VerificationCode migration is unspecified and can fail on existing rows; code generation still uses `Math.random`. | Add `prisma/migrations/**`; delete or backfill legacy rows and drop `code`; use `crypto.randomInt`. |
| 6 | Low | Task 6/8 | The recover signature omits `recoveryWrappedDek`, `recoveryIv`, the endpoint, and the confirm value. | Sign all submitted wrap fields and the endpoint/confirm. |
| 7 | Low | Task 2/6 | The canonical KDF serialization is undefined and `isCiphertextV2` accepts a header-only blob. | Canonical KDF is `buildAad(["kdf", algo, iterations, salt])`; require at least 33 decoded bytes; add a shared test vector. |
| 8 | Low | Task 7 | The previous-wrap fallback does not verify the DEK. | Run `verifyDek` on the fallback; a mismatch renders an error. |
| 9 | Low | Section 6, Task 1/7 | The rollback text keeps the deleted script, and the unscoped searches match this plan document. | Revert the commit instead; scope searches to `src scripts package.json`. |

## Positive observations

1. The three Review 2 High corrections are testable and correct.
2. The new Medium controls are concrete: previous-wrap expiry and revoke, null-key fail-closed, composite OTP unique, empty-bin gate, unlock-with-ciphertext invariant, payload-bound challenge, baseline verification, settings route, AAD domain separation, legacy-module search, account-delete removal, and script deletion.
3. No contract sends the password, recovery key, raw DEK, or auth private key to the server.
4. Locked notes stay ciphertext in the bin and are intended to be exempt from purge.

## Next step

Revision 4 addresses every finding above. A focused re-review must confirm the baseline fix, challenge storage, purge and permanent-delete rules, OTP migration, and the signed-field and AAD details before implementation starts.
