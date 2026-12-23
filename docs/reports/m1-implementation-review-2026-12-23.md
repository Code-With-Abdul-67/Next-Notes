# M1 implementation review, 2026-12-23

## Candidate

- Candidate: `m1-r2`
- Base: `7b2b840`
- Scope: plan Tasks 1-4 (v2 ciphertext format, vault key hierarchy, crypto worker, test harness, non-destructive build)
- Review: independent subagent review, re-review after `m1-r1` returned CHANGES REQUIRED

## Verdict

PASS. No new High or Critical issues. M1 is accepted.

## Blockers from m1-r1 and their fixes

| Blocker | Fix | Evidence |
|---|---|---|
| Timeout left the worker alive and uncounted; queue was unbounded | FIFO queue capped at `MAX_PENDING = 4`; timeout calls `handleCrash` (terminate, count, reject queued); `onmessageerror` wired; crash counter resets on success | `client.ts`; client tests for timeout, crash, queue bound, dispose |
| Recovery unwrap returned a non-extractable DEK, so Task 8 rotation was not implementable | `rewrapDek` unwraps to a transient extractable DEK inside one function scope and re-wraps immediately | `keys.ts`; recovery-to-new-KEK test passes `verifyDek` |
| Build and browser off-main-thread evidence were missing | Build passes with `next build --webpack`; a real browser probe returned `worker-ok:465ms` | `pnpm build` exit 0; `docs/reports/worker-probe-2026-12-23.md` |

## Evidence

- `pnpm test`: 4 files, 27 tests passed after the advisory fixes (24 at the re-review).
- `pnpm exec tsc -p tsconfig.json --noEmit`: exit 0.
- `pnpm lint` on the changed files: clean. The repository still has 5 pre-existing errors outside this scope.
- `pnpm build`: exit 0; no source file is newer than `.next/BUILD_ID`.
- `rg "accept-data-loss|scripts/migrate" src scripts package.json`: no matches.
- Browser probe: `worker-ok:465ms` (see `docs/reports/worker-probe-2026-12-23.md`).

## Advisories and disposition

| Advisory | Disposition |
|---|---|
| Inline fallback is silent | `CryptoWorkerClient.mode` getter added. Task 7 must surface the degraded state. |
| Server-controlled iterations could exceed the 15 s timeout | KDF ceiling lowered to 2,000,000; the default remains 1,000,000. |
| The worker is not reachable from app code, so the build does not prove worker emission | Task 7 wires `CryptoWorkerClient`; the probe artifact is recorded; worker emission must be re-checked in Task 7. |
| The cited build predated the last edits | Rebuilt after the final edit; `find src -newer .next/BUILD_ID` is empty. |
| Password Unicode normalization | `deriveKek` normalizes to NFC; a composed/decomposed test passes. |
| `generateDek` returns the transient extractable DEK | Task 7/8 should add a `createVaultKeys` lifecycle helper and keep the extractable DEK inside it. |
| No worker dispose | `dispose()` added and tested; Task 7 calls it on lock, logout, and unmount. |
| `worker.ts` has no unit test | Deferred to Task 7; the browser probe is the current evidence. |
| Crash budget compared with `>` | Changed to `>=`. |

## Residual risk

- The worker is not in the production bundle until Task 7 imports it.
- The browser probe was a temporary local harness, not an app route.
- Task 7 must re-verify worker emission from the production bundle and add the `worker.ts` unit test.

## Decision

M1 accepted. Proceed to M2 (Vault model and baseline migration, API, local setup and unlock, recovery key, proof of DEK possession).
