-- Purpose-scoped OTPs. Existing rows were issued under the old email-unique
-- scheme and cannot be matched safely after the purpose/codeHash change.
DELETE FROM "VerificationCode";

DROP INDEX "VerificationCode_email_key";

ALTER TABLE "VerificationCode" ADD COLUMN "purpose" TEXT NOT NULL;
ALTER TABLE "VerificationCode" ADD COLUMN "codeHash" TEXT NOT NULL;
ALTER TABLE "VerificationCode" DROP COLUMN "code";

CREATE UNIQUE INDEX "VerificationCode_email_purpose_key" ON "VerificationCode"("email", "purpose");
