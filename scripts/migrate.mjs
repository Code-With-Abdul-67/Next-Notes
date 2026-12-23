/**
 * Migration script — runs before Next.js build on Vercel.
 * Uses the direct (non-pooled) Postgres URL for schema changes.
 * Falls back to DATABASE_URL if the direct URL isn't set.
 *
 * Vercel injects these as real environment variables; locally they usually live
 * only in .env, so we read that too. Without this the script silently skipped
 * every local build, which is how a schema change can ship without its columns.
 */
import { execSync } from "child_process";
import { existsSync, readFileSync } from "node:fs";

const resolveUrl = () =>
  process.env.notes_db_PRISMA_DATABASE_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL;

/** Minimal .env reader — existing environment always wins. */
function loadDotEnv() {
  if (!existsSync(".env")) return;
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

let directUrl = resolveUrl();
if (!directUrl) {
  loadDotEnv();
  directUrl = resolveUrl();
}

if (!directUrl) {
  console.error("No database URL found. Skipping migration.");
  process.exit(0);
}

console.log("Running prisma db push...");
try {
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: directUrl },
  });
  console.log("prisma db push completed successfully.");
} catch (err) {
  console.error("prisma db push failed:", err.message);
  process.exit(1);
}
