<h3>NEXT Notes</h3>

A premium, secure, and beautifully designed note-taking workspace built with **Next.js 16**, **client-side AES-256-GCM vault encryption**, and a glassmorphism UI.

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=flat-square&logo=prisma)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38BDF8?style=flat-square&logo=tailwindcss)

---

## ✨ Key Features

### 1- 🔐 Authentication
- Google OAuth sign-in via NextAuth.js
- JWT session strategy with persistent login
- Logout confirmation modal

### 2- 📒 Notes
- Create, edit, and delete notes with title and content
- **Auto-save** — existing notes save automatically
- **Live word & character count** in the editor
- **Pin notes** — pinned notes sort to the top with a "Pinned / Others" section divider
- **Duplicate notes** — one-click copy of any note
- **Sort options** — Last edited / Date created / Title A–Z
- **Export notes** — download all visible notes as a `.json` file
- **Search** — debounced full-text search across title and content
- **Keyboard shortcut** — `Ctrl+N` / `Cmd+N` to open new note from anywhere

### 3- 📝 To Do Lists
- Create, edit, and delete notes with title and content
- Update Tasks as **Urgent, High, Medium and Low**
- Add specific tags for **better management** of tasks

### 4- 🔒 Secret Vault
- **AES-256-GCM client-side encryption** — your vault password never leaves the browser
- PBKDF2-SHA512 key derivation with 1,000,000 iterations, run in a worker
- Create, unlock, and lock the vault; the password derives the key locally
- **Vault auto-lock** — automatically locks after 10 minutes of inactivity
- **Lock Vault button** in the vault header with confirmation modal
- **Recovery key** — shown once; a password change rewraps the same key and keeps the old wrap for 7 days. There is no password reset: losing both the password and the recovery key makes vault notes unrecoverable
- Vault notes are fully encrypted before being sent to the server — the server sees ciphertext and metadata, never plaintext
- Redirects to vault setup when trying to lock a note without a vault

### 5- 🗑️ Recycle Bin
- Soft-delete notes — move to bin and recover later
- Permanently delete individual notes or empty the entire bin; locked notes stay encrypted and both actions require an email code
- Notes in the bin cannot be edited

### 6- 🤖 Nora AI
- **Chat assistant** — ask anything and get an answer, powered by SenseNova (`sensenova-6.8-flash-lite`)
- **Templates** — one-click "Summarize all notes" and "Fix grammar in notes"
- **Bring your own API key** — paste a SenseNova key in Settings; it is stored only in your browser's `localStorage` (up to 10 keys), never written to a file, the repo, or the database
- **Key pool with health checks** — keys are tried one at a time; exhausted or rejected keys turn red and the next one is used automatically
- **Server-side proxy** — every request goes through the app's own backend, so the browser never talks to SenseNova directly (no CORS issues)
- **Server-built prompts** — the summarize/grammar templates read your notes from the database on the server, so full note text never round-trips through the browser. Vault notes are skipped; non-vault note text and prompts are sent to SenseNova

### 7- 🎨 Themes
- **Nine built-in themes** plus a **custom theme** (accent, background gradient, glow, blur)
- **Sober default** — quiet dark theme with an indigo accent; the vivid ones (Black Pink, Cyber Neon, Synthwave, etc.) are opt-in
- **Theme-reactive UI** — the active theme drives the accent color, surfaces, and borders through CSS variables
- **Per-user persistence** — theme choice is saved to the database and applied instantly

### 8- ⚡ Command Palette & Settings
- **Command palette** — `Ctrl+K` / `Cmd+K` to jump between sections, create a note, open settings, or log out
- **Settings modal** — three tabs: Theme Styling, My Account, and Nora AI
- **Keyboard shortcuts modal** — a quick reference for all shortcuts
- **PWA install prompt** — add the app to your home screen / desktop

---

## 🛡️ Security

| Area | Implementation |
|---|---|
| Vault encryption | AES-256-GCM, client-side only, versioned v2 header |
| Vault key hierarchy | Password-derived KEK wraps a random DEK; the password never leaves the browser |
| Key derivation | PBKDF2-SHA512, 1,000,000 iterations, in a worker |
| Password storage | None; the server stores only wrapped keys and KDF metadata |
| Vault password reset | None; the recovery key is the only recovery path; losing both makes vault notes unrecoverable |
| Brute-force protection | 5-attempt OTP lockout, 10 challenges/min, 12+ character password |
| Timing attack prevention | `crypto.timingSafeEqual` for OTP and challenge comparison |
| Input sanitization | Title capped at 500 chars, content at 100k chars |
| Permanent delete guard | Notes must be in bin; locked notes and empty-bin require a purpose-scoped email OTP plus typed confirmation |
| Session security | JWT strategy; nonce CSP; same-origin checks; HSTS; API `no-store` |
| AI keys | Stored only in the browser (`localStorage`); never committed, never persisted server-side |
| Non-vault data | Notes, todos, and metadata are server-readable; only vault notes and folder names are end-to-end encrypted |
| Nora AI | Non-vault note text and prompts are sent to SenseNova; vault notes are skipped |
| Vault rollback | Not detected; a malicious server can serve an older valid ciphertext for the same note |

### What the server sees

| Data | Server can read |
|---|---|
| Vault note | ciphertext, ciphertext length, note id, folder id, color, pin/deleted flags, timestamps; title, content, and tags are empty strings |
| Vault folder | encrypted folder name ciphertext and flags; not the name |
| Vault key material | wrapped DEK, salt, KDF parameters, recovery-wrapped DEK, auth public key, and the previous wrap during the 7-day grace window |
| Non-vault note or todo | title, content, tags, flags, timestamps |
| Account | Google email/name/avatar and session JWT |
| Nora | prompt text and non-vault note text sent to SenseNova; vault notes are skipped |

The server never sees the vault password, recovery key, DEK, or plaintext vault notes. It does see ciphertext and the metadata above.

### Password change and recovery

A password change unwraps the DEK with the old password and rewraps it with the new one; note ciphertext is unchanged. The old wrap is kept for 7 days so an open tab can finish, then it is cleared. The recovery key rewraps the same DEK. There is no password reset: losing both the password and the recovery key makes vault notes unrecoverable.

### Same-note rollback

A malicious or compromised server can serve an older, valid ciphertext for the same note and the client will decrypt it. The v2 header binds ciphertext to the user and note id, but there is no client-side version history or transparency log, so rollback is not detected.

---

## 🚀 Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript 5 |
| Database | PostgreSQL via Prisma 6 |
| Auth | NextAuth.js v4 + Google OAuth |
| Encryption | Web Crypto API (AES-256-GCM) |
| AI | SenseNova API (OpenAI-compatible) |
| UI Components | NextUI v2 |
| Animations | Framer Motion |
| Icons | Lucide React |
| Styling | Tailwind CSS v3 |
| Markdown | react-markdown + remark-gfm |
| Command palette | cmdk |
| Drag & drop | @hello-pangea/dnd |
| Email | Nodemailer + Gmail SMTP |
| Deployment | Vercel |

---

## 📁 Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── auth/[...nextauth]/   # NextAuth route
│   │   ├── notes/                # CRUD + folders + empty-bin + duplicate
│   │   ├── folders/              # Encrypted folder names + note assignment
│   │   ├── todos/                # To-do CRUD + clear completed
│   │   ├── nora/                 # AI proxy: ask, check, notes (templates)
│   │   ├── user/                 # Account deletion request/confirm with OTP
│   │   └── vault/                # Setup, status, challenge, change-password, recover, revoke, delete
│   ├── globals.css               # Glass UI + sheen animation utilities
│   ├── layout.tsx
│   └── page.tsx                  # Login screen + Dashboard entry
├── proxy.ts                      # Nonce CSP, HSTS, origin checks, API no-store
├── backend/
│   └── lib/
│       ├── auth.ts               # NextAuth config
│       ├── prisma.ts             # DB singleton
│       ├── email.ts              # Nodemailer Gmail SMTP
│       ├── otp.ts                # Purpose-scoped OTP service
│       ├── notes.ts              # Note invariants
│       ├── folders.ts            # Folder invariants
│       ├── http.ts               # Same-origin checks
│       └── vault.ts              # Vault metadata and challenge helpers
└── frontend/
    ├── components/
    │   ├── layout/               # Dashboard, Sidebar, InstallPrompt, UpdatePrompt
    │   ├── notes/                # NoteCard, NoteEditorModal, BinDeleteModal
    │   ├── todos/                # TodoList, TodoCard
    │   ├── nora/                 # NoraSection (chat + templates)
    │   ├── vault/                # VaultLock, VaultUnlockModal, VaultDeleteModal, ChangeVaultPasswordModal, FolderSidebar
    │   └── ui/                   # CommandPalette, SettingsModal, ShortcutsModal, Toast, DeleteAccountModal
    ├── context/
    │   └── ThemeContext.tsx      # Theme palettes + CSS-variable application
    └── lib/
        ├── crypto/               # AES-256-GCM format, KDF, keys, worker client
        ├── vault/                # Vault provider, note encryption, folder encryption, proof helpers
        ├── apikeys.tsx           # Nora key pool (localStorage) + ladder
        └── useIsMac.ts           # Platform detection for shortcut hints
```


## 🔁 Legacy vault migration

The old server-side vault password is removed in stages. Take a verified backup before starting.

1. Verify the baseline on a copy. On an existing pre-baseline database (tables present, no `_prisma_migrations`), mark the baseline applied:
   `pnpm exec prisma migrate resolve --applied 20261223200000_baseline`
   For a fresh empty database, skip the wipe and run `pnpm db:migrate` directly. Skip steps 1 and 2 entirely on a database already at M2.
2. Apply only the vault metadata migration and record it, leaving the drop pending:
   `pnpm exec prisma db execute --file prisma/migrations/20261223200100_vault_folders/migration.sql --schema prisma/schema.prisma`
   `pnpm exec prisma migrate resolve --applied 20261223200100_vault_folders`
   Then run `pnpm exec prisma migrate status`. It must list exactly two pending migrations, `20261224000000_drop_vault_password` and `20261224000100_otp_purposes`, and `User.vaultPassword` and `VerificationCode.code` must still exist. Stop if any is false.
3. Set `VAULT_MIGRATION_MODE=1` and deploy the M4 app build. New vault setup returns 503. Keep the mode set until after step 7.
4. Preview the wipe: `pnpm db:wipe-legacy --dry-run`. The output shows the database name and counts for v1, v1 unlocked, new-format, unknown, legacy password users, and Vault rows.
5. Apply the wipe with the database name from step 4:
   `VAULT_MIGRATION_MODE=1 pnpm db:wipe-legacy --apply --database=<name>`
   If step 4 or 5 exits non-zero, stop. Exit 2 means a `Vault` row exists, exit 3 means a new-format note exists, exit 4 means an unknown locked/ciphertext row exists, and exit 5 means an apply guard failed. Do not apply the drop on an ad-hoc decision. If exit 2 or 3 confirms the new vault is already in use, skip the wipe and apply the drop at step 7 only after confirming zero confirmed-v1 rows and recording the decision.
6. Deploy the M4 app build whose code no longer reads `User.vaultPassword` or `VerificationCode.code` (`rg "vaultPassword" src` returns only the wipe integration test; OTPs use `codeHash` and `purpose`), then re-run steps 4 and 5 immediately before the drop. The old app cannot serve after step 7.
7. Apply both pending migrations: `pnpm db:migrate`. This applies `20261224000000_drop_vault_password` and `20261224000100_otp_purposes`. The OTP migration deletes legacy verification codes, so outstanding codes stop working.
8. Unset `VAULT_MIGRATION_MODE`; verify `User` has no `vaultPassword`, `VerificationCode` has no `code` and has `codeHash`/`purpose`, and no non-v2 locked rows remain.

The wipe deletes only confirmed legacy v1 rows: valid base64 of at least 44 bytes, no NXV header, and empty title/content. It also removes confirmed v1 rows that the legacy bin flow unlocked. It refuses if any `Vault` row, any new-format (NXV) note, or any unknown locked/ciphertext row exists. The apply step requires `VAULT_MIGRATION_MODE=1`, an explicit `--apply`, and a matching `--database`. Re-running is safe. The destructive wipe integration test runs only when `WIPE_INTEGRATION_DB` is set to a disposable URL; plain `pnpm test` skips it. The `20261224000100_otp_purposes` migration deletes legacy verification codes and drops `VerificationCode.code`; it is a breaking change for the old app.

### Vercel builds

`vercel.json` runs `pnpm vercel-build`. On a production Vercel deployment it applies pending Prisma migrations with the direct (non-pooled) database URL before building the app. Preview deployments skip migrations, and local or CI `pnpm build` stays DDL-free. Set `POSTGRES_URL_NON_POOLING` or `notes_db_PRISMA_DATABASE_URL` in the Vercel project. For a non-Vercel deployment, run `pnpm db:migrate` yourself.

## 🐛 Known Behaviour

- **Vault recovery keeps notes** — the recovery key rewraps the same DEK, and a password change keeps the old wrap for 7 days. There is no password reset: losing both the password and the recovery key makes vault notes unrecoverable. The server never sees the password or plaintext.
- **Same-note rollback is not detected** — a malicious server can serve an older valid ciphertext for the same note; see the security model above.
- **Only vault data is end-to-end encrypted** — non-vault notes, todos, metadata, and Nora prompts are server-readable; Nora sends non-vault note text to SenseNova and skips vault notes.
- **Vault search** — vault notes store empty strings in the database (encrypted data is in a separate field), so server-side search doesn't match vault notes.
- **Nora AI keys** — keys live only in the browser. Clearing site data removes them, and you'll need to paste a key again in Settings. There are two SenseNova gateways, `.ai` (international) and `.cn` (mainland China); a key from one doesn't work on the other, and this app uses the international one.
