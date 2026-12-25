# Security Master Plan Review 4: Zero-Knowledge Hardening

Date: 2026-12-23
Plan: `docs/plans/zero-knowledge-hardening-plan.md` (Revision 4)
Previous reviews: `security-master-2026-12-23-plan-review.md`, `-2.md`, `-3.md`
Repository revision: `7b2b840`
Reviewer: independent plan-level review (fresh context, read-only)
Verdict: **CHANGES REQUIRED**

## Summary

The Review 3 High is fixed correctly: the baseline is generated from an empty database to the full schema, the live-copy diff is only an empty verification, and the target resolves the baseline before `migrate deploy`. The reviewer confirmed `prisma/migrations/` does not exist and the P3005 path is real. One new High remains: the note-level destructive routes reuse the vault-wide `DELETE_VAULT` token, so a single-note action could wipe the entire vault. No Critical was found.

## Blocking finding

| # | Severity | Task | Finding | Minimum correction | Negative check |
|:--|:--|:--|:--|:--|:--|
| 1 | High | Task 13, Task 15, Section 1 | `DELETE /api/notes/[id]` and empty-bin are told to require "the OTP plus `DELETE_VAULT`", but no note-level OTP request route or purpose exists; the only `DELETE_VAULT` consumer deletes the whole vault. An implementer wiring the existing handler turns one note delete into a full vault wipe. | Add `POST /api/notes/[id]/delete-request` with purpose `note_delete`; `DELETE /api/notes/[id]` accepts `{code, confirm: "DELETE_NOTE"}` and deletes one row; empty-bin accepts `{code, confirm: "EMPTY_BIN"}`; `DELETE_VAULT` remains only for the vault routes. | A `vault_reset` or `vault_delete` code returns 403 on the note route; `DELETE_VAULT` returns 400; after `DELETE_NOTE` the Vault row and every other locked note remain. |

## Non-blocking findings

| # | Severity | Task | Finding | Correction |
|:--|:--|:--|:--|:--|
| 2 | Medium | Task 5 | The baseline may include `Vault` if generated after the model change, and the resolve would mark it applied without creating the table. | Generate the baseline from the unmodified schema first; add `Vault` in a second migration; assert the baseline has no `CREATE TABLE "Vault"` and `Vault` exists after deploy. |
| 3 | Medium | Task 6/8 | The recover contract has no `code` and no `vault_recover` purpose. | Add `POST /api/vault/recover-request`, add `code` to recover, consume the OTP and challenge in one transaction. |
| 4 | Medium | Task 6/14 | `GET /status` has side effects and challenge issuance has no DB-backed limit; a cross-site GET can invalidate a user's challenge. | Make status read-only; add `POST /api/vault/challenge` with a DB-backed 10/min limit; re-issue the same unconsumed nonce; apply origin checks. |
| 5 | Medium | Task 9 | The wipe-to-deploy window lets the legacy client create a bcrypt hash and v1 notes. | Return 503 from the legacy setup route while `VAULT_MIGRATION_MODE=1`; hide the legacy UI; re-run the idempotent wipe before the Task 10 drop. |
| 6 | Medium | Task 5/15 | `OTP_PEPPER` and `VAULT_CHALLENGE_SECRET` are undefined or can fail open. | Add `OTP_PEPPER` (32+ bytes); use HMAC-SHA256; fail closed when either secret is unset; add both to CI. |
| 7 | Medium | Task 6 | The signature digest is a bare concatenation and differs per endpoint. | Use `buildAad` per endpoint; change-password covers kdf, wrappedDek, wrappedDekIv, endpoint, confirm; recover adds the recovery fields; add shared vectors. |
| 8 | Low | Task 15 | The `Math.random` search is unscoped and matches the plan document. | Scope to `src scripts package.json`. |
| 9 | Low | Section 6 | M5 still says to keep the deleted build script. | Prove `db:migrate` before Task 1 deletes it. |
| 10 | Low | Section 4 | The runbook resolves only on the copy. | Verify on the copy, resolve on the target, then deploy. |
| 11 | Low | Task 11 | Locked writes do not validate the v2 header server-side. | Call `isCiphertextV2` on every locked write and return 400 for a non-v2 blob. |
| 12 | Low | Task 15 | Legacy OTP rows can be backfilled into a destructive purpose. | Delete legacy rows; do not backfill. |
| 13 | Low | Task 11 | UUID strictness could break existing cuid path params. | Apply UUID strictness only to the POST body id; `[id]` accepts the existing cuid format. |

## Positive observations

1. The baseline fix is correct and the P3005 path is asserted.
2. The purge predicate `isDeleted: true, isLocked: false, updatedAt < cutoff` matches the real defect in the current route.
3. `isCiphertextV2`'s 33-byte floor and `4E 58 56 02` comparison are correct.
4. The challenge is server-stored and consumed atomically.
5. No contract sends the password, recovery key, raw DEK, or auth private key to the server.

## Next step

Revision 5 addresses every finding above. A final focused review must confirm the note-level delete tokens and the recover OTP before implementation starts.
