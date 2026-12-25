# Crypto worker browser probe, 2026-12-23

## Purpose

Confirm that the v2 crypto worker performs the password KDF off the main thread in a real browser and returns a usable `CryptoKey`.

## Setup

- Bundled `src/frontend/lib/crypto/worker.ts` and a small main script with esbuild 0.28.2.
- Served the bundle over `http://127.0.0.1:8765`.
- The page created a module `Worker`, generated random KDF parameters, and posted a `deriveKek` request with PBKDF2-SHA512 at 1,000,000 iterations and a 32-byte salt.
- The worker returned a `CryptoKey`; the page checked `instanceof CryptoKey`.

## Result

`worker-ok:465ms`

The worker derived the KEK in 465 ms and returned a structured-cloned `CryptoKey` to the main thread.

## Notes

- The probe is a one-off harness outside the repository and is not committed.
- No secrets or user data were used; the password was a fixed test phrase.
- Task 7 must wire `CryptoWorkerClient` into the vault UI and add a browser test that asserts worker emission from the production bundle.
