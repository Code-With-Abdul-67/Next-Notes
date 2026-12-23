import nodemailer from "nodemailer";

export async function sendVaultResetEmail(toEmail: string, code: string) {
  // Create transporter fresh each call so env vars are always current
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true, // SSL
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: `"NEXT Notes" <${process.env.SMTP_EMAIL}>`,
    to: toEmail,
    subject: "Your Vault Reset Code — NEXT Notes",
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #040209; color: #F4F2F7; max-width: 480px; margin: 0 auto; padding: 40px 24px; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 32px;">
          <div style="display: inline-block; width: 56px; height: 56px; background: linear-gradient(135deg, #7C3AED, #4F46E5); border-radius: 14px; margin-bottom: 16px; text-align: center; line-height: 56px;">
            <span style="font-size: 24px; line-height: 1; vertical-align: middle;">🔐</span>
          </div>
          <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #F4F2F7;">Vault Reset Code</h1>
          <p style="margin: 8px 0 0; color: rgba(244,242,247,0.5); font-size: 14px;">NEXT Notes Secret Vault</p>
        </div>

        <p style="color: rgba(244,242,247,0.7); font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
          You requested a reset of your vault master password. Enter the code below to continue. It expires in <strong style="color: #F4F2F7;">5 minutes</strong>.
        </p>

        <div style="background: rgba(79,70,229,0.12); border: 1px solid rgba(79,70,229,0.3); border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
          <p style="margin: 0 0 8px; font-size: 12px; color: rgba(244,242,247,0.4); letter-spacing: 2px; text-transform: uppercase;">Your Reset Code</p>
          <p style="margin: 0; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #C084FC; font-family: 'Courier New', monospace;">${code}</p>
        </div>

        <p style="color: rgba(244,242,247,0.4); font-size: 12px; line-height: 1.6; text-align: center;">
          If you didn't request this, you can safely ignore this email.<br/>
          Your vault remains locked and secure.
        </p>
      </div>
    `,
  });
}

export async function sendAccountDeletionEmail(toEmail: string, code: string) {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: `"NEXT Notes" <${process.env.SMTP_EMAIL}>`,
    to: toEmail,
    subject: "Confirm Account Deletion — NEXT Notes",
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #040209; color: #F4F2F7; max-width: 480px; margin: 0 auto; padding: 40px 24px; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 32px;">
          <div style="display: inline-block; width: 56px; height: 56px; background: linear-gradient(135deg, #DC2626, #9F1239); border-radius: 14px; margin-bottom: 16px; text-align: center; line-height: 56px;">
            <span style="font-size: 24px; line-height: 1; vertical-align: middle;">🗑️</span>
          </div>
          <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #F4F2F7;">Account Deletion</h1>
          <p style="margin: 8px 0 0; color: rgba(244,242,247,0.5); font-size: 14px;">NEXT Notes Workspace</p>
        </div>

        <p style="color: rgba(244,242,247,0.7); font-size: 14px; line-height: 1.6; margin-bottom: 8px;">
          We received a request to <strong style="color: #F87171;">permanently delete</strong> your NEXT Notes account and all associated data — notes, vault, and tasks.
        </p>
        <p style="color: rgba(244,242,247,0.7); font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
          Enter the code below to confirm. It expires in <strong style="color: #F4F2F7;">60 seconds</strong>.
        </p>

        <div style="background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.25); border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
          <p style="margin: 0 0 8px; font-size: 12px; color: rgba(244,242,247,0.4); letter-spacing: 2px; text-transform: uppercase;">Deletion Code</p>
          <p style="margin: 0; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #F87171; font-family: 'Courier New', monospace;">${code}</p>
        </div>

        <p style="color: rgba(244,242,247,0.4); font-size: 12px; line-height: 1.6; text-align: center;">
          If you didn't request this, ignore this email — your account is safe.<br/>
          This action is <strong style="color: #F87171;">irreversible</strong> once confirmed.
        </p>
      </div>
    `,
  });
}

export async function sendVaultRecoverEmail(toEmail: string, code: string) {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: `"NEXT Notes" <${process.env.SMTP_EMAIL}>`,
    to: toEmail,
    subject: "Vault Recovery Code — NEXT Notes",
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #040209; color: #F4F2F7; max-width: 480px; margin: 0 auto; padding: 40px 24px; border-radius: 16px;">
        <h1 style="margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #F4F2F7;">Vault Recovery Code</h1>
        <p style="color: rgba(244,242,247,0.7); font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
          Enter this code with your recovery key to recover the vault. It expires in <strong style="color: #F4F2F7;">5 minutes</strong>.
        </p>
        <div style="background: rgba(79,70,229,0.12); border: 1px solid rgba(79,70,229,0.3); border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
          <p style="margin: 0 0 8px; font-size: 12px; color: rgba(244,242,247,0.4); letter-spacing: 2px; text-transform: uppercase;">Recovery Code</p>
          <p style="margin: 0; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #C084FC; font-family: 'Courier New', monospace;">${code}</p>
        </div>
        <p style="color: rgba(244,242,247,0.4); font-size: 12px; line-height: 1.6; text-align: center;">
          If you didn't request this, ignore this email. Your vault stays locked.
        </p>
      </div>
    `,
  });
}

export async function sendVaultDeleteEmail(toEmail: string, code: string) {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: `"NEXT Notes" <${process.env.SMTP_EMAIL}>`,
    to: toEmail,
    subject: "Delete Vault Code — NEXT Notes",
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #040209; color: #F4F2F7; max-width: 480px; margin: 0 auto; padding: 40px 24px; border-radius: 16px;">
        <h1 style="margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #F87171;">Delete Vault</h1>
        <p style="color: rgba(244,242,247,0.7); font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
          Enter this code to delete the vault and every locked note. It expires in <strong style="color: #F4F2F7;">5 minutes</strong>.
        </p>
        <div style="background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.25); border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 24px;">
          <p style="margin: 0 0 8px; font-size: 12px; color: rgba(244,242,247,0.4); letter-spacing: 2px; text-transform: uppercase;">Deletion Code</p>
          <p style="margin: 0; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #F87171; font-family: 'Courier New', monospace;">${code}</p>
        </div>
        <p style="color: rgba(244,242,247,0.4); font-size: 12px; line-height: 1.6; text-align: center;">
          If you didn't request this, ignore this email. The vault is safe.
        </p>
      </div>
    `,
  });
}

export async function sendVaultChangedEmail(
  toEmail: string,
  kind: "changed" | "recovered"
) {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  const title = kind === "changed" ? "Vault Key Changed" : "Vault Recovered";
  const detail =
    kind === "changed"
      ? "Your vault master password was changed. The previous key remains valid for 7 days."
      : "Your vault was recovered with a recovery key. The recovery key was rotated.";

  await transporter.sendMail({
    from: `"NEXT Notes" <${process.env.SMTP_EMAIL}>`,
    to: toEmail,
    subject: `${title} — NEXT Notes`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #040209; color: #F4F2F7; max-width: 480px; margin: 0 auto; padding: 40px 24px; border-radius: 16px;">
        <h1 style="margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #F4F2F7;">${title}</h1>
        <p style="color: rgba(244,242,247,0.7); font-size: 14px; line-height: 1.6;">${detail}</p>
        <p style="color: rgba(244,242,247,0.4); font-size: 12px; line-height: 1.6; margin-top: 24px;">
          If this wasn't you, recover the vault immediately with your recovery key and contact support.
        </p>
      </div>
    `,
  });
}
