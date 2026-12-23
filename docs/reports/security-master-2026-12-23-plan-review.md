# Security Master Plan Review: Zero-Knowledge Hardening

Date: 2026-12-23
Plan: `docs/plans/zero-knowledge-hardening-plan.md`
Audit: `docs/reports/security-master-2026-12-23.md`
Repository revision: `7b2b840`
Reviewer: independent plan-level review (fresh context, read-only)
Verdict: **CHANGES REQUIRED**

## Summary

The key hierarchy is correct and closes the audit's headline defect: the password never leaves the browser, the server stores only salt, KDF parameters, wrapped DEK, recovery wrap, and a verifier, the DEK is random and non-extractable, and the v2 format binds userId, noteId, and field as AES-GCM additional data. The v1 read path is deleted with an owner-approved wipe, and drafts, lock hygiene, CSP, and OTP are in scope.

The gaps are negative enforcement, not cryptography. The plan must fix four High findings before implementation, and should address the Medium findings in the same revision.

## Blocking findings

| # | Severity | Task | Finding | Minimum correction | Negative check |
|:--|:--|:--|:--|:--|:--|
| 1 | High | Task 6, Task 8 | Change-password and recover let any session plus OTP holder replace the DEK wrap with no proof of DEK possession. A non-destructive-looking endpoint becomes a silent, irreversible vault wipe and bypasses the `DELETE_VAULT` confirmation. | Store a DEK-possession verifier. Add an ECDSA P-256 auth key pair whose private key is wrapped by the DEK; the server stores the public key. Change and recover must sign a server-issued challenge; the server verifies it constant-time. Also keep the previous wrap for a grace window, email-notify on every wrap change, and require a typed confirmation distinct from `DELETE_VAULT`. | With a session and a valid OTP but no password and no recovery key, POST a randomly generated wrap to change-password and recover. Both must return 403/400. The owner's correct password must still unlock all notes. |
| 2 | High | Task 9 | The wipe keys on `isLocked` alone and will delete v2 notes created after Task 7 ships. | Select only rows without the v2 `NXV` magic. Refuse to proceed if any v2 row or any `Vault` row exists. Make dry-run a required mode. Run the wipe before the Task 7 deploy. | Seed one v1 locked note and one v2 locked note. The wipe deletes only the v1 row, prints counts only, and a second run is a no-op. |
| 3 | High | Task 5, Task 16 | The repository has no `prisma/migrations` baseline; the live schema was built with `db push`. `migrate deploy` fails on the existing database with P3005. | Add a baseline task: generate a baseline migration from the current schema, mark it applied with `prisma migrate resolve --applied` on the existing database, and verify `migrate deploy` on a copy of the current database. Name the disposable Postgres used by each task. | Restore a copy of the current database, run `pnpm db:migrate`, and assert exit 0, `_prisma_migrations` created, `Vault` added, existing rows preserved, and a second run is a no-op. |
| 4 | High | Task 10 vs Task 16 | The build still runs `prisma db push --accept-data-loss`; Task 10's schema drop is applied by the build before the manual wipe and Task 16 removes the destructive step too late. | Remove the migrate step from `build` and make `scripts/migrate.mjs` refuse to run when `NODE_ENV=production` or `VERCEL=1`. Move this to M1. Sequence Task 10 after a verified pre-deploy wipe. | Check out the Task 10 commit with a seeded database and run `pnpm build`: no DDL and no `_prisma_migrations` writes. The drop happens only when `pnpm db:migrate` is invoked. |
| 5 | High | Tasks 3, 7, 8 | The audit's 12+ character password requirement was dropped. The wrapped DEK is the cheapest offline target, so a 4-character password still undermines the design. | Enforce a 12+ character minimum with a basic strength check at setup and change-password. Reject before sending any request. Document that the server cannot enforce it. | Setup with an 8-character password must send zero requests. The server's setup path must be unreachable in that state. |

## Non-blocking findings

| # | Severity | Task | Finding | Correction |
|:--|:--|:--|:--|:--|
| 6 | Medium | Task 13 | `GET /api/notes?trash=true` filters `isLocked=false`, so a binned vault note disappears from both views and the placeholder cannot render. | Add `src/app/api/notes/route.ts` to Task 13. Return deleted notes regardless of `isLocked`, never decrypt server-side, and decide that locked notes are exempt from the 30-day auto-purge. |
| 7 | Medium | Task 11 | The invariant is written against the request payload, but PUT merges. `{isLocked:true}` alone leaves plaintext at rest. | Evaluate the invariant on the merged record. Reject or force-clear any locked note that would keep plaintext. Apply the same rule to POST. |
| 8 | Medium | Task 14 | "No console violations" passes when the header is missing or `script-src` has `unsafe-inline`. | Assert the header on `/` contains a per-request nonce and no `script-src 'unsafe-inline'`; assert an un-nonced inline script is blocked; assert a second route. `proxy.ts` does not exist yet, so Task 14 creates it. |
| 9 | Medium | Task 12 | The legacy `note-editor-draft` key is global, not per user, and is not purged. Plaintext vault drafts survive the deploy. | Purge the legacy key on first load, scope drafts per userId, and clear the draft as soon as `isLocked` becomes true. |
| 10 | Medium | Task 8 | Recovery re-wraps the DEK but leaves the recovery key valid forever with no signal. | Rotate the recovery key during recovery, show the new key once, email-notify on recovery use and wrap change. |
| 11 | Medium | Task 11 | A client-supplied note id can collide with another user's id; the catch-all returns 500, creating an existence oracle. | Strict UUID validation, no upsert, map P2002 to a generic 409, and state that the id is never used to address an existing row on POST. |
| 12 | Medium | Task 12 | The client renders whatever title/content the server returns for a locked note. | For locked notes, the only accepted path is decrypt of a v2 ciphertext. Missing or invalid ciphertext renders a placeholder and never falls back to plaintext. |
| 13 | Low | Task 7 | KDF parameters are validated on write only. A hostile server can return iterations=1 or 1e9. | Validate on read: algorithm allowlist, iterations floor and ceiling, salt length; fail closed. Bind the KDF parameters into the wrapped-DEK AAD. |
| 14 | Low | Task 2 | `buildAad(parts: string[])` leaves the encoding ambiguous. | Use a length-prefixed canonical encoding and pin it with a test that different part splits produce different AAD values. |
| 15 | Low | Task 2, Task 7 | The new `src/frontend/lib/crypto/` directory conflicts with the existing `src/frontend/lib/crypto.ts`; the old module keeps resolving. | Rename the legacy file in Task 2 and update its imports; delete it in Task 7. Assert with `rg` that only the new module remains. |

## Positive observations

1. The key hierarchy is correct: random non-extractable DEK, password-derived KEK used only for wrap/unwrap, local verifier, no server-side password hash.
2. The v2 format authenticates a header plus userId, noteId, and field with per-domain labels, defeating cross-note swaps and rollback.
3. Existing controls support the plan: duplicate refuses locked notes, every route derives userId from the session, and Nora excludes locked rows.
4. The OTP design addresses the audit's rate-limit and plaintext-code findings.

## Next step

Revise the plan in place, map every finding above to a task change, and re-run the affected-boundary review. Implementation remains blocked until the revised plan passes.
