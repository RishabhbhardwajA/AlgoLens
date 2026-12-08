import nodemailer, { type Transporter } from "nodemailer";
import { config } from "../config/env.js";

export interface EmailSendResult {
  delivered: boolean;
  channel: "brevo" | "resend" | "smtp" | "console-fallback";
}

export class EmailDeliveryError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = "EmailDeliveryError";
    this.statusCode = statusCode;
  }
}

let cachedSmtpTransporter: Transporter | null = null;

function parseEmailAddress(raw: string): { name?: string; email: string } {
  const match = raw.match(/^\s*(?:"?([^"<]+?)"?\s*)?<([^>\s]+)>\s*$/);
  if (match) {
    const email = match[2].trim();
    const name = match[1]?.trim();
    return name ? { name, email } : { email };
  }
  return { email: raw.trim() };
}

function resolveSenderHeader(): string {
  const rawFrom = config.EMAIL_FROM?.trim();
  if (rawFrom && !rawFrom.includes("noreply@algolens.dev")) {
    return rawFrom;
  }
  if (config.SMTP_USER) {
    return `AlgoLens <${config.SMTP_USER}>`;
  }
  return rawFrom || "AlgoLens <noreply@algolens.dev>";
}

function getSmtpTransporter(): Transporter | null {
  if (!config.SMTP_HOST || !config.SMTP_USER || !config.SMTP_PASS) {
    return null;
  }
  if (!cachedSmtpTransporter) {
    const port = config.SMTP_PORT || 587;
    const isGmail = config.SMTP_HOST.toLowerCase().includes("gmail");
    const smtpPass = isGmail ? config.SMTP_PASS.replace(/\s+/g, "") : config.SMTP_PASS;
    cachedSmtpTransporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: config.SMTP_USER,
        pass: smtpPass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
  }
  return cachedSmtpTransporter;
}

async function sendViaBrevo(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  const sender = parseEmailAddress(resolveSenderHeader());
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": config.BREVO_API_KEY!,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: sender.name || "AlgoLens", email: sender.email },
      to: [{ email: params.to }],
      subject: params.subject,
      htmlContent: params.html,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Brevo API error (${response.status}): ${detail.slice(0, 200)}`);
  }
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY!}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: resolveSenderHeader(),
      to: [params.to],
      subject: params.subject,
      html: params.html,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend API error (${response.status}): ${detail.slice(0, 200)}`);
  }
}

// Test-only observer caches populated strictly when NODE_ENV === "test"; never exposed over HTTP.
const testOtpCache = new Map<string, string>();
const testResetTokenCache = new Map<string, string>();

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  devLabel: string;
  devDetails: Record<string, string>;
}): Promise<EmailSendResult> {
  if (process.env.NODE_ENV !== "test") {
    if (config.BREVO_API_KEY) {
      try {
        await sendViaBrevo(params);
        return { delivered: true, channel: "brevo" };
      } catch (err: any) {
        console.error(`[AlgoLens Mail Error] Brevo HTTPS delivery failed: ${err?.message || err}`);
        if (config.isProduction) {
          throw new EmailDeliveryError(
            "Unable to send verification email right now. Please try again shortly or continue with Google Sign-In."
          );
        }
      }
    }

    if (config.RESEND_API_KEY) {
      try {
        await sendViaResend(params);
        return { delivered: true, channel: "resend" };
      } catch (err: any) {
        console.error(`[AlgoLens Mail Error] Resend HTTPS delivery failed: ${err?.message || err}`);
        if (config.isProduction) {
          throw new EmailDeliveryError(
            "Unable to send verification email right now. Please try again shortly or continue with Google Sign-In."
          );
        }
      }
    }

    const transporter = getSmtpTransporter();
    if (transporter) {
      try {
        await transporter.sendMail({
          from: resolveSenderHeader(),
          to: params.to,
          subject: params.subject,
          html: params.html,
        });
        return { delivered: true, channel: "smtp" };
      } catch (err: any) {
        if (!config.isProduction) {
          console.warn(
            `\n[AlgoLens Mail Warning] SMTP delivery failed (${err?.message || "connection error"}). ` +
              `Verify SMTP_HOST / SMTP_USER / SMTP_PASS (for Gmail use a 16-char App Password). Falling back to console output.`
          );
        } else {
          console.error(`[AlgoLens Mail Error] SMTP delivery failed: ${err?.message || err}`);
          throw new EmailDeliveryError(
            "Email verification via SMTP is unreachable from this server (Render Free blocks SMTP ports). Configure BREVO_API_KEY or RESEND_API_KEY, or sign in with Google."
          );
        }
      }
    }
  }

  if (config.isProduction) {
    console.warn(
      `[AlgoLens Auth Warning] No email provider (BREVO_API_KEY / RESEND_API_KEY / SMTP_HOST) configured in production for ${params.devLabel} to ${params.to}`
    );
    throw new EmailDeliveryError(
      "Email verification is not configured on this server yet. Please continue with Google Sign-In."
    );
  }

  const formattedDetails = Object.entries(params.devDetails)
    .map(([label, value]) => `${label.padEnd(10)}: ${value}`)
    .join("\n");

  console.log(
    `\n========================================================\n` +
      `[AlgoLens Dev Mail] ${params.devLabel}\n` +
      `Recipient : ${params.to}\n` +
      `${formattedDetails}\n` +
      `========================================================\n`
  );

  return { delivered: true, channel: "console-fallback" };
}

export const emailService = {
  getLastTestOtp(email: string): string | undefined {
    if (process.env.NODE_ENV !== "test") return undefined;
    return testOtpCache.get(email.trim().toLowerCase());
  },

  clearTestOtps(): void {
    testOtpCache.clear();
  },

  getLastTestResetToken(email: string): string | undefined {
    if (process.env.NODE_ENV !== "test") return undefined;
    return testResetTokenCache.get(email.trim().toLowerCase());
  },

  clearTestResetTokens(): void {
    testResetTokenCache.clear();
  },

  /**
   * Sends a 6-digit verification OTP email.
   */
  async sendOtpEmail(params: {
    to: string;
    name: string;
    otpCode: string;
    expiresMinutes?: number;
  }): Promise<EmailSendResult> {
    const expiresMinutes = params.expiresMinutes ?? 10;

    if (process.env.NODE_ENV === "test") {
      testOtpCache.set(params.to.trim().toLowerCase(), params.otpCode);
    }

    return sendTransactionalEmail({
      to: params.to,
      subject: `${params.otpCode} is your AlgoLens verification code`,
      html: `
        <div style="font-family: Inter, system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #0f172a; margin-top: 0;">Verify your AlgoLens email</h2>
          <p style="color: #475569; font-size: 14px;">Hi ${escapeHtml(params.name)},</p>
          <p style="color: #475569; font-size: 14px;">Enter this 6-digit verification code to complete your signup:</p>
          <div style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #4f46e5; background: #eef2ff; padding: 16px; border-radius: 10px; text-align: center; margin: 20px 0;">
            ${escapeHtml(params.otpCode)}
          </div>
          <p style="color: #64748b; font-size: 12px;">This code expires in ${expiresMinutes} minutes. If you didn't request this, you can safely ignore this email.</p>
        </div>
      `,
      devLabel: "Email Verification Code",
      devDetails: {
        "OTP Code": params.otpCode,
        Expires: `${expiresMinutes} minutes`,
      },
    });
  },

  /**
   * Sends a password reset token via configured mail provider or dev console fallback.
   */
  async sendPasswordResetEmail(params: {
    to: string;
    name: string;
    resetToken: string;
    expiresMinutes?: number;
  }): Promise<EmailSendResult> {
    const expiresMinutes = params.expiresMinutes ?? 60;

    if (process.env.NODE_ENV === "test") {
      testResetTokenCache.set(params.to.trim().toLowerCase(), params.resetToken);
    }

    return sendTransactionalEmail({
      to: params.to,
      subject: "Reset your AlgoLens password",
      html: `
        <div style="font-family: Inter, system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #0f172a; margin-top: 0;">Reset your AlgoLens password</h2>
          <p style="color: #475569; font-size: 14px;">Hi ${escapeHtml(params.name)},</p>
          <p style="color: #475569; font-size: 14px;">Use the reset token below on the password reset page:</p>
          <div style="font-size: 13px; font-family: monospace; word-break: break-all; color: #1e293b; background: #f8fafc; padding: 14px; border: 1px solid #e2e8f0; border-radius: 10px; margin: 20px 0;">
            ${escapeHtml(params.resetToken)}
          </div>
          <p style="color: #64748b; font-size: 12px;">This token expires in ${expiresMinutes} minutes. If you didn't request a password reset, you can safely ignore this email.</p>
        </div>
      `,
      devLabel: "Password Reset Token",
      devDetails: {
        Token: params.resetToken,
        Expires: `${expiresMinutes} minutes`,
      },
    });
  },
};
