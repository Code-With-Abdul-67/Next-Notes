<h3>NEXT Notes</h3>

A premium, secure, and beautifully designed note-taking workspace built with **Next.js 16**, **AES-256-GCM client-side encryption**, and a glassmorphism UI.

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
- PBKDF2 key derivation with SHA-256, 100,000 iterations
- Create, unlock, and lock the vault with a master password
- **Vault auto-lock** — automatically locks after 10 minutes of inactivity
- **Lock Vault button** in the vault header with confirmation modal
- **Forgot password** — sends a 6-digit OTP to your registered email (5-minute expiry)
- Vault notes are fully encrypted before being sent to the server — the server never sees plaintext
- Redirects to vault setup when trying to lock a note without a vault

### 5- 🗑️ Recycle Bin
- Soft-delete notes — move to bin and recover later
- Permanently delete individual notes or empty the entire bin
- Notes in the bin cannot be edited

### 6- 🤖 Nora AI
- **Chat assistant** — ask anything and get an answer, powered by SenseNova (`sensenova-6.8-flash-lite`)
- **Templates** — one-click "Summarize all notes" and "Fix grammar in notes"
- **Bring your own API key** — paste a SenseNova key in Settings; it is stored only in your browser's `localStorage` (up to 10 keys), never written to a file, the repo, or the database
- **Key pool with health checks** — keys are tried one at a time; exhausted or rejected keys turn red and the next one is used automatically
- **Server-side proxy** — every request goes through the app's own backend, so the browser never talks to SenseNova directly (no CORS issues)
- **Server-built prompts** — the summarize/grammar templates read your notes from the database on the server, so full note text never round-trips through the browser. Vault notes are skipped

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
| Vault encryption | AES-256-GCM, client-side only |
| Key derivation | PBKDF2-SHA256, 100k iterations |
| Password storage | bcrypt (12 rounds) |
| Brute-force protection | 5 attempts / 15 min rate limit on vault verify |
| Timing attack prevention | `crypto.timingSafeEqual` for OTP comparison |
| Input sanitization | Title capped at 500 chars, content at 100k chars |
| Permanent delete guard | Notes must be in bin before permanent deletion |
| Session security | JWT strategy, `refetchOnWindowFocus: false` |
| AI keys | Stored only in the browser (`localStorage`); never committed, never persisted server-side |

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
│   │   ├── notes/                # CRUD + empty-bin + duplicate
│   │   ├── todos/                # To-do CRUD + clear completed
│   │   ├── nora/                 # AI proxy: ask, check, notes (templates)
│   │   ├── user/                 # Account deletion
│   │   └── vault/                # Setup, verify, reset, delete
│   ├── globals.css               # Glass UI + sheen animation utilities
│   ├── layout.tsx
│   └── page.tsx                  # Login screen + Dashboard entry
├── backend/
│   └── lib/
│       ├── auth.ts               # NextAuth config
│       ├── prisma.ts             # DB singleton
│       └── email.ts              # Nodemailer Gmail SMTP
└── frontend/
    ├── components/
    │   ├── layout/               # Dashboard, Sidebar, InstallPrompt, UpdatePrompt
    │   ├── notes/                # NoteCard, NoteEditorModal
    │   ├── todos/                # TodoList, TodoCard
    │   ├── nora/                 # NoraSection (chat + templates)
    │   ├── vault/                # VaultLock, VaultReset, VaultUnlockModal
    │   └── ui/                   # CommandPalette, SettingsModal, ShortcutsModal, Toast
    ├── context/
    │   └── ThemeContext.tsx      # Theme palettes + CSS-variable application
    └── lib/
        ├── crypto.ts             # AES-256-GCM encrypt/decrypt utilities
        ├── apikeys.tsx           # Nora key pool (localStorage) + ladder
        └── useIsMac.ts           # Platform detection for shortcut hints
```


## 🐛 Known Behaviour

- **Vault password reset deletes all vault notes** — this is intentional. Because encryption is client-side, the server cannot re-encrypt notes with the new password. This is the same behaviour as professional password managers.
- **Vault search** — vault notes store empty strings in the database (encrypted data is in a separate field), so server-side search doesn't match vault notes.
- **Nora AI keys** — keys live only in the browser. Clearing site data removes them, and you'll need to paste a key again in Settings. There are two SenseNova gateways, `.ai` (international) and `.cn` (mainland China); a key from one doesn't work on the other, and this app uses the international one.
