# Security Master Plan Review 5: Zero-Knowledge Hardening

Date: 2026-12-23
Plan: `docs/plans/zero-knowledge-hardening-plan.md` (Revision 5, updated to Revision 6 with advisory fixes)
Previous reviews: `security-master-2026-12-23-plan-review.md`, `-2.md`, `-3.md`, `-4.md`
Repository revision: `7b2b840`
Reviewer: independent plan-level review (fresh context, read-only)
Verdict: **PASS**

## Summary

Revision 5 fixes the Review 4 High. Note-level destructive actions now have their own purposes and typed confirmations: `note_delete` with `DELETE_NOTE`, `empty_bin` with `EMPTY_BIN`, and `DELETE_VAULT` limited to the vault routes. The Vault row and every other locked note survive a note-level delete.

The Medium corrections hold: the baseline comes from the unmodified schema first, with no `CREATE TABLE "Vault"`; recover has a `vault_recover` OTP consumed in the same transaction; `GET /status` is read-only and `POST /api/vault/challenge` has a DB-backed 10/min limit with nonce re-issue; the legacy setup route returns 503 under `VAULT_MIGRATION_MODE=1`; `OTP_PEPPER` and `VAULT_CHALLENGE_SECRET` fail closed; change-password and recover use per-endpoint `buildAad` digests with shared vectors.

No new High or Critical issue was found. The remaining observations are advisory and were applied in Revision 6.

## Advisory observations applied

| # | Severity | Task | Observation | Revision 6 change |
|:--|:--|:--|:--|:--|
| 1 | Medium | Task 13/15 | Empty-bin had no OTP issuance route and a session-only wording. | Added `POST /api/notes/empty-bin/request` with purpose `empty_bin`; empty-bin now requires `{code, confirm: "EMPTY_BIN"}` and a session-only request returns 401/403 with zero deletions. |
| 2 | Low | Section 1, Task 13 | The empty-bin response shape was ambiguous. | Empty-bin returns `{deleted, lockedCount}`; locked rows remain and are deleted individually. |
| 3 | Low | Section 1 | The inverse token restriction was unstated. | Each destructive route accepts only its own token; the vault routes reject `DELETE_NOTE`/`EMPTY_BIN` with 400. |
| 4 | Low | Task 6 | The file list omitted the new challenge and recover-request routes. | Added `challenge/route.ts` and `recover-request/route.ts`. |
| 5 | Low | Task 6 | Concurrency tests covered only same-endpoint changes. | Added change-vs-recover and reset-vs-change concurrency tests. |

## Positive observations

1. The High is fixed with distinct purposes, typed confirmations, and a survival assertion for the Vault row and other locked notes.
2. The Medium corrections are present and testable: baseline-before-Vault, `vault_recover` OTP, read-only status plus POST challenge, 503 legacy setup, fail-closed secrets, and per-endpoint digests.
3. The locked-row 409 and the `isDeleted/isLocked/updatedAt` purge predicate close the current empty-bin and auto-purge defects.
4. The existing session-only vault delete-confirm route is slated for rewrite with a fresh OTP and a typed `DELETE_VAULT`.
5. No contract sends the password, recovery key, raw DEK, or auth private key to the server; the challenge and OTP are consumed in the same transaction as the wrap update.

## Next step

Implementation may proceed with M1 (Tasks 1-4). This verdict is plan-level only; it is not implementation evidence or release approval.
