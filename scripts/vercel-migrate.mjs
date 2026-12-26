/**
 * Vercel production builds only: apply pending Prisma migrations with the
 * direct (non-pooled) database URL before the app build.
 *
 * Local and CI builds keep `pnpm build` DDL-free. Preview deployments skip
 * migrations so a branch preview cannot change the production schema.
 */
import { execSync } from "node:child_process";

if (!process.env.VERCEL) {
  console.log("Not running on Vercel; skipping migrations.");
  process.exit(0);
}

if (process.env.VERCEL_ENV !== "production") {
  console.log(`Skipping migrations for VERCEL_ENV=${process.env.VERCEL_ENV ?? "unknown"}.`);
  process.exit(0);
}

const directUrl =
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.notes_db_PRISMA_DATABASE_URL ||
  process.env.DATABASE_URL;

if (!directUrl) {
  console.error(
    "No database URL found. Set POSTGRES_URL_NON_POOLING or DATABASE_URL in Vercel."
  );
  process.exit(1);
}

console.log("Applying pending Prisma migrations...");
execSync("prisma migrate deploy", {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: directUrl },
});
