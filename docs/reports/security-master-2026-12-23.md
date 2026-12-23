# Security Audit: Zero-Knowledge Vault

Date: 2026-12-23
Repository: `Next-Notes`
Revision: `7b2b840` (`xbeast`), working tree clean at audit start
Scope: vault key management, note encryption, vault APIs, vault UI, Nora AI boundary, repository hygiene
Method: code review of the current tree, targeted repository scan, and a PBKDF2 timing probe. No live exploit run and no production data were used.

## Executive summary

The vault note *content* is encrypted in the browser before it reaches the server, and the server does not receive vault note plaintext. That part is real. The key management around it is not zero-knowledge, and several supporting paths leak plaintext or weaken the key.

The headline problem is that the user's vault password is sent to the server on setup and on every unlock, and the server stores a bcrypt hash of it. A server compromise, a logging middleware, or a malicious dependency therefore recovers the root secret and can decrypt every vault note. The client-side KDF is also weak (PBKDF2-SHA256, 100,000 iterations, below the OWASP minimum), the same password is used directly as the note key with a per-note salt, there is no DEK or key wrapping, no ciphertext version or authenticated header, and no CSP on application pages. Vault drafts are written to `localStorage` in plaintext, and vault tags are stored in plaintext.

Verdict: **not production-grade zero-knowledge today**. The encryption primitive is sound; the key lifecycle, metadata handling, and browser hardening are not.

## Current data flow

1. Setup: the browser POSTs the plaintext vault password to `/api/vault/setup`; the server stores `bcrypt(password, 10)` in `User.vaultPassword` (`src/app/api/vault/setup/route.ts:18-35`).
2. Unlock: the browser POSTs the plaintext password to `/api/vault/verify` on every unlock; the server compares it to the bcrypt hash (`src/frontend/components/vault/VaultUnlockModal.tsx:27-31`, `src/app/api/vault/verify/route.ts:52`).
3. Encrypt a note: the browser derives a key from `password + random 16-byte salt` with PBKDF2-SHA256/100k, runs AES-256-GCM, and stores `base64(salt | iv | ciphertext)` in `Note.encryptedData`; `Note.title` and `Note.content` are blanked (`src/frontend/lib/crypto.ts:12-105`, `src/frontend/components/layout/Dashboard.tsx:255-258`).
4. Decrypt a note: the browser repeats the KDF per note using the salt embedded in that note, then AES-GCM decrypts (`src/frontend/components/layout/Dashboard.tsx:183-197`).
5. Metadata: `tags`, `color`, `isPinned`, `isLocked`, timestamps, and note count remain server-readable. Vault tags are stored in plaintext.

This is client-side encryption with server-side password verification. It is not zero-knowledge, because the server learns the password and can decrypt with it.

## Findings

| # | Severity | Category | Location | Vulnerability | Attack vector | Fix |
|:--|:--|:--|:--|:--|:--|:--|
| 1 | Critical | Key management | `src/frontend/components/vault/VaultLock.tsx:95-99`, `VaultUnlockModal.tsx:27-31`, `src/app/api/vault/setup/route.ts:16`, `src/app/api/vault/verify/route.ts:21` | The plaintext vault password is sent to the server on setup and on every unlock. | A compromised server, a logging proxy, or a malicious dependency captures the password and decrypts every vault note. The README claim "your vault password never leaves the browser" is false. | Derive the KEK and unwrap the DEK in the browser. Send only `salt`, KDF parameters, `wrappedDek`, `wrappedDekIv`, and `verifierCipher`. Verify the password locally by unwrapping and checking the verifier. |
| 2 | Critical | Cryptography | `src/frontend/lib/crypto.ts:12,32`, `src/app/api/vault/setup/route.ts:18,31`, `src/app/api/vault/verify/route.ts:52`, `src/app/api/vault/reset-confirm/route.ts:24` | The password minimum is 4 characters, the KDF is PBKDF2-SHA256/100k, and the server stores a bcrypt cost-10 hash of the same password. | A database leak exposes the bcrypt hash. An attacker cracks a 4-character password quickly, recovers the vault password, and decrypts all notes. The weak client KDF does not matter once the bcrypt hash is the cheaper target. | Remove the server-side password hash. Enforce a 12+ character passphrase with a strength check. Use Argon2id or PBKDF2-SHA512 at 1,000,000 iterations in a worker. Add a recovery key or an explicit destructive reset. |
| 3 | High | Key lifecycle | `src/frontend/lib/crypto.ts:64-105`, `src/app/api/vault/reset-confirm/route.ts:54-58` | No DEK and no key wrapping. Every note is encrypted directly from the password with a per-note salt. | A password change requires re-encrypting every note or deleting them. The current reset deletes all vault notes. A weak password compromises all notes at once. Unlocking N notes runs N PBKDF2 derivations. | Generate one random AES-256-GCM DEK. Wrap it with a password-derived KEK. Re-wrap on password change. Encrypt notes with the DEK and a versioned header. |
| 4 | High | Confidentiality | `src/frontend/components/notes/NoteEditorModal.tsx:76-100,183-191` | New-note drafts are written to `localStorage` in plaintext even when the note is being created in the vault. | Any XSS, browser extension, or other user on the device reads the vault draft. The draft survives vault lock and lasts 7 days. | Never persist vault drafts in plaintext. Keep them in memory, or encrypt them with the DEK. Clear them on lock and logout. |
| 5 | High | Browser policy | `next.config.ts:17-55` | No CSP on application pages. A CSP is set only for `/sw.js`. | An XSS in a dependency or extension can read the in-memory password and all decrypted notes, then exfiltrate them. For an encryption app, CSP is a primary control. | Add a nonce-based CSP in `proxy.ts` (Next 16) with `script-src 'self' 'nonce-...' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`. Add HSTS and `Permissions-Policy`. |
| 6 | High | Authorization | `src/app/api/vault/delete-confirm/route.ts:6-28`, `src/app/api/vault/reset-confirm/route.ts:28-58` | Destructive vault actions require only a session. The reset OTP has no attempt limit. | A hijacked session can wipe every vault note. A session plus mailbox access can reset the password and delete the vault. The OTP is 6 digits with no attempt counter, so guessing is possible inside the 5-minute window. | Require a fresh vault password or OTP re-auth for delete and reset. Hash OTPs, add an attempt counter and a shared rate limit, and require a typed confirmation for destructive actions. |
| 7 | Medium | Metadata | `src/frontend/components/layout/Dashboard.tsx:255-265`, `src/app/api/notes/route.ts:78-97`, `prisma/schema.prisma:51-65` | Vault note `tags` (and `color`, `isPinned`, timestamps) remain plaintext. Tags are sent for locked notes and are not cleared. | A server or database reader learns sensitive labels such as "therapy", "salary", or "divorce", plus activity times and note counts. | Include tags in the encrypted payload and clear `Note.tags` for locked notes. Document the remaining metadata leakage (counts, timestamps, sizes). |
| 8 | Medium | Integrity | `src/frontend/lib/crypto.ts:60-105` | The ciphertext has no magic, version, flags, or authenticated header. There is no AAD binding to user, note, or field. | A malicious server can roll a note back to an older ciphertext. It can flip `isLocked` and serve plaintext, or swap fields. The client cannot tell. Cross-note swaps fail only because each note has a different salt. | Add a v2 header and pass it to AES-GCM as `additionalData`, bound to `userId + noteId + field`. Fail closed on non-ciphertext. Keep v1 read support only for migration. |
| 9 | Medium | Rate limiting | `src/app/api/vault/verify/route.ts:8-10` | The vault verify limiter is an in-memory `Map`. On Vercel each instance has its own map. | An attacker spreads attempts across instances and bypasses the 5-per-15-minute limit. | Use a shared store (database or Redis) keyed by user and IP. Remove the verify endpoint once unlock is local. |
| 10 | Medium | Performance | `src/frontend/lib/crypto.ts:64-105`, `Dashboard.tsx:183-197` | PBKDF2 runs on the main thread once per note. | Measured 43.4 ms per 100k derivation on this host. A 100-note vault costs several seconds of frozen UI on desktop and more on mobile. | Derive the KEK once in a worker. Decrypt notes with the DEK, which is fast. Add a worker queue with a crash guard. |
| 11 | Medium | Session hygiene | `src/frontend/components/layout/Dashboard.tsx:461-465` | Locking the vault clears the password ref but leaves decrypted notes in React state. | After "Lock Vault", decrypted titles and content remain in memory and in the DOM until the next fetch or view change. | Clear `notes`, the editor state, and decrypted tags on lock. Drop the DEK reference. |
| 12 | Medium | Data handling | `src/frontend/components/layout/Dashboard.tsx:393-411` | Moving a vault note to the recycle bin decrypts it and stores plaintext on the server. | A user who bins a vault note unintentionally gives the server its plaintext. The confirmation text does not say this. | Keep vault notes encrypted in the bin. Show "Encrypted vault note" in the bin. Require an explicit "Remove from Vault" to decrypt. |
| 13 | Medium | Recovery | `src/app/api/vault/reset-confirm/route.ts:54-58`, `README.md:147-150` | There is no password change flow, only a reset that deletes all vault notes. There is no recovery key. | A forgotten password means permanent data loss. The reset path is also a data-destruction path for a session attacker. | Add change-password (re-wrap the DEK with the old password), and a recovery key generated at setup. Keep the destructive reset as a clearly labeled last resort. |
| 14 | Medium | Input validation | `src/app/api/notes/route.ts:76-99`, `src/app/api/notes/[id]/route.ts:47-61` | `encryptedData` has no size cap. There is no server invariant that `isLocked` implies ciphertext and empty plaintext. | A client can store arbitrarily large blobs (storage abuse) or mark plaintext as locked. | Cap `encryptedData` (for example 1.5 MB base64). Reject a locked note with plaintext title/content or missing ciphertext. Validate the format with `isCiphertext`. |
| 15 | Medium | Caching | `src/app/api/notes/route.ts`, `src/app/api/vault/status/route.ts` | No `Cache-Control: no-store` on authenticated note and vault responses. | A browser or intermediary cache can retain plaintext notes or vault ciphertext after logout. | Add `Cache-Control: no-store` to all `/api/*` responses. |
| 16 | Medium | Deployment | `scripts/migrate.mjs:24`, `package.json:8` | The production build runs `prisma db push --accept-data-loss`. | Any schema drift can silently drop data during a deploy. | Use `prisma migrate deploy` in a separate release step. Never pass `--accept-data-loss` in production. |
| 17 | Medium | Test coverage | repository | There are no tests and no test script. | The crypto format, wrong-password path, tamper detection, and migration have no regression protection. | Add Vitest tests for round-trip, wrong password, tamper, header/AAD mismatch, v1-to-v2 migration, and vault API invariants. Add CI. |
| 18 | Medium | Claims | `README.md:36-37,42,76-84`, `src/app/page.tsx:117` | The README and login screen claim "your vault password never leaves the browser" and "end-to-end encryption" for the app. | Users are given a security guarantee the code does not provide. This is a trust and compliance problem even before an incident. | Publish an accurate security model: vault content is client-encrypted; the password is currently sent to the server; non-vault notes are server-readable; Nora AI sends non-vault notes to SenseNova; metadata leaks. |
| 19 | Low | Repository hygiene | `prisma/dev.db`, `check_schema.js`, `eslint_report.txt` tracked in Git | A SQLite dev database and debug artifacts are committed. The database is currently empty, but it should not be tracked. | A future local database could leak real notes into a commit. | `git rm --cached` the artifacts, add `prisma/dev.db` to `.gitignore`, and remove `check_schema.js` and `eslint_report.txt`. |
| 20 | Low | Authorization | `src/app/api/user/route.ts:6-24` | `DELETE /api/user` deletes the account with only a session, bypassing the OTP flow used by the UI. | A session attacker or a CSRF-style request can delete the account and all notes without the email code. | Remove the route, or require the same OTP flow as `delete-confirm`. |
| 21 | Low | OTP handling | `prisma/schema.prisma:83-89`, `src/app/api/vault/reset-request/route.ts:31-37` | OTPs are stored in plaintext and shared by the reset and account-deletion flows in one table. | A database reader sees live codes. One flow can overwrite the other's code. | Hash the codes, add a `purpose` field, and add an attempt counter. |
| 22 | Low | Accessibility and metadata | `src/app/layout.tsx:22-28,11` | `userScalable: false` and `maximumScale: 1` prevent zoom. The manifest path is `/manifest.json` while the route is `/manifest.webmanifest`. | Low-vision users cannot zoom. The PWA manifest may 404. | Allow zoom (`maximumScale: 5`, `userScalable: true`) and point the metadata at the real manifest route. |

## Positive observations

1. AES-256-GCM is used with a fresh 12-byte IV per encryption and a random 16-byte salt. The primitive choice is correct.
2. Note and todo routes check ownership (`userId`) on read, update, and delete, and permanent deletion requires the note to be in the bin first.
3. Nora AI explicitly excludes locked notes from its server-built prompts (`src/app/api/nora/notes/route.ts:81-85`), so vault content is not sent to the model provider.
4. The vault auto-locks after 10 minutes and the session signs out after 30 minutes. The password is kept in memory, not persisted.
5. OTP comparison uses `timingSafeEqual`, and the expiry is checked before the comparison.
6. No live secrets are tracked in Git. `.env*` is ignored and `.env.example` contains placeholders.

## Verification performed

- `pnpm run lint`: fails with 5 errors and 17 warnings (for example `react-hooks/set-state-in-effect` in `DeleteAccountModal.tsx`, `VaultReset.tsx`, and `useIsMac.ts`, plus unescaped entities). This is the pre-existing baseline, not introduced by the audit.
- `pnpm run build` was not run. The build script executes `scripts/migrate.mjs`, which runs `prisma db push --skip-generate --accept-data-loss` against the configured database. I stopped rather than perform a potentially destructive schema operation on the owner's data.
- PBKDF2 probe on this host (Node WebCrypto): 100,000 SHA-256 = 43.4 ms; 600,000 SHA-256 = 216.9 ms; 1,000,000 SHA-512 = 477.2 ms. This supports the per-note main-thread finding and shows that a one-time DEK unlock cost is acceptable.
- Repository scan: no live secret patterns in tracked files. `prisma/dev.db` is tracked and empty. `check_schema.js` and `eslint_report.txt` are tracked. No test files exist.

## Limitations

- No dynamic exploit was run against a deployed instance. Findings are based on the code at revision `7b2b840`.
- No browser XSS or CSP bypass test was run.
- No multi-user IDOR fuzzing was run. Ownership checks were reviewed in code.
- The development database was empty, so no real user data was examined.

## Next step

Remediation is planned in `docs/plans/zero-knowledge-hardening-plan.md`. The plan is security-sensitive (encryption, authentication, personal data) and requires a `security-master` plan review and owner approval before implementation. Critical and High findings are ordered first.
