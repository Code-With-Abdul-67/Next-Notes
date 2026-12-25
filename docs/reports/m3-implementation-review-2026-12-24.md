# M3 implementation review, 2026-12-24

## Scope

Candidate `m3-r1` / `m3-r2` / `m3-r3`, base `8d41785`, branch `xbeast`. Covers plan Tasks 9 and 10: the guarded legacy wipe, removal of the legacy password path, and the `User.vaultPassword` drop. The live database was not touched.

## Verdicts

- `m3-r1` (`deleg_c25a7036`): **CHANGES REQUIRED**. Two High findings.
- `m3-r2` (`deleg_5e34244b`): **CHANGES REQUIRED**. One High runbook finding.
- `m3-r3` (`deleg_3acf587a`): **PASS**. The corrected runbook and env guard were independently reproduced; no new High or Critical finding.

## High findings and fixes

1. **The wipe could delete plaintext notes flagged locked.** The original selector treated every locked note without a v2 header as legacy, including a null or plaintext `encryptedData` created by `PUT {isLocked:true}`.
   - Fix: classify every locked or ciphertext-bearing note. A confirmed v1 row needs valid standard base64 of at least 44 bytes, no NXV header, and empty title/content. Any NXV note is new-format; any other locked/ciphertext row is unknown. Vault rows exit 2, new-format notes exit 3, unknown rows exit 4. Confirmed v1 rows are deleted whether locked or unlocked by the legacy bin flow.
   - Evidence: the isolated wipe test on `next_notes_wipe2` covers v1 locked, v1 unlocked, null-ciphertext, Vault, mixed v1+v2, and v3 NXV cases.

2. **The integration test could point at the live database.** `WIPE_INTEGRATION_DB` was only a boolean, and the child used the ambient `DATABASE_URL`.
   - Fix: `WIPE_INTEGRATION_DB` is now the disposable connection URL. The test creates its own `PrismaClient` from it, passes it to the child, asserts `current_database()`, and skips unless the database name matches `next_notes_*` or `*_test`. It throws if the legacy column is already dropped.
   - Evidence: the test passed on `next_notes_wipe2`; it skips against non-disposable names.

3. **The runbook applied the drop at step 2.** `pnpm db:migrate` applies every pending migration, including `20261224000000_drop_vault_password`, before the wipe.
   - Fix: step 2 now applies only the vault metadata SQL with `prisma db execute` and records it with `migrate resolve --applied 20261223200100_vault_folders`. Step 7 is the only drop. The runbook also checks `migrate status`, stops on non-zero wipe exits, requires a step-6 build with no `vaultPassword` reader, and keeps `VAULT_MIGRATION_MODE` set until after the drop.
   - Evidence: on `next_notes_runbook`, after step 2 `User.vaultPassword` still existed; the final `db:migrate` applied only the drop and removed it.

## Verification

- Isolated wipe test on `next_notes_wipe2`: passed, including v1 locked/unlocked deletion, hash clear, null/Vault/v2/v3 refusals, mixed v1+v2 leaving v1 intact, and apply guards including the missing migration mode.
- Runbook on `next_notes_runbook`: baseline resolve, vault metadata execute and resolve, column present, then only the drop applied.
- Fresh `next_notes_m3`: all three migrations applied; no `vaultPassword`; `Vault` and `Folder` present.
- `VAULT_MIGRATION_MODE=1`: setup returned 503; the vault view shows a paused setup card.
- `GET /api/user/settings` with a signed session: 200, same shape minus the legacy flag.
- `pnpm test`: 44 passed, 2 integration tests skipped by default.
- `tsc --noEmit`: 0. `pnpm build`: 0. Lint unchanged at the base 5 errors and 17 warnings.

## Residual and open

- The live wipe and drop are not executed. They need a verified backup, the M3 code deployed with `VAULT_MIGRATION_MODE=1`, and owner approval of the exact target.
- The four legacy files remain because the agent's combined delete command was blocked by the approvals deny rule `*[ ;&|(]rm *[-]r*`. They are inert stubs: verify 503, reset 410, reset component no-op. The owner can delete them before commit.
- The destructive wipe integration test runs only when `WIPE_INTEGRATION_DB` is set to a disposable URL; plain `pnpm test` skips it.
- The pre-baseline runbook was verified by the reviewer on a disposable copy. The live target still needs its own backup and dry-run.
