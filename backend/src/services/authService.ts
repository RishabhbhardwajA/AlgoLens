import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { userRepository, sanitizeUser } from "../repositories/userRepository.js";
import { config, JWT_SECRET } from "../config/env.js";
import { emailService } from "./emailService.js";
import type { SanitizedUser, UserRecord, UserStats } from "../types/index.js";

export { JWT_SECRET };
export const JWT_EXPIRES_IN = "7d";
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;

export class AuthServiceError extends Error {
  statusCode: number;
  code?: string;
  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = "AuthServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function hmacSha256(payload: string): string {
  return crypto
    .createHmac("sha256", JWT_SECRET)
    .update(payload)
    .digest("hex");
}

function hashOtp(email: string, otp: string): string {
  return hmacSha256(`${email.trim().toLowerCase()}:${otp.trim()}`);
}

function hashResetToken(token: string): string {
  return hmacSha256(`password-reset:${token.trim()}`);
}

function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function sessionCredentialTag(user: Pick<UserRecord, "id" | "password_hash">): string {
  return hmacSha256(`session-credential:${user.id}:${user.password_hash ?? ""}`);
}

function signSessionToken(user: Pick<UserRecord, "id" | "email" | "password_hash">): string {
  return jwt.sign({ id: user.id, email: user.email, credentialTag: sessionCredentialTag(user) }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: JWT_EXPIRES_IN,
  });
}

export const authService = {
  /**
   * Initiates email + password signup by generating a cryptographically random 6-digit OTP,
   * storing its salted HMAC hash with a 10-minute TTL, and emailing it to the user.
   */
  async register(params: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ requiresOtp: boolean; email: string; cooldownSeconds: number; message: string }> {
    const cleanEmail = params.email.trim().toLowerCase();
    const existing = await userRepository.findUserByEmail(cleanEmail);

    if (existing && (existing.password_hash !== null || existing.auth_provider === "local" || existing.auth_provider === "both")) {
      throw new AuthServiceError(
        "An account with this email address already exists. Please log in.",
        409
      );
    }

    const activeOtp = await userRepository.findActiveOtp(cleanEmail);
    if (activeOtp) {
      const elapsedMs = Date.now() - new Date(activeOtp.last_sent_at).getTime();
      if (elapsedMs < OTP_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
        throw new AuthServiceError(
          `Please wait ${waitSec} seconds before requesting a new verification code.`,
          429
        );
      }
    }

    const passwordHash = await bcrypt.hash(params.password, 10);
    const otpCode = generateNumericOtp();
    const otpHash = hashOtp(cleanEmail, otpCode);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

    const stored = await userRepository.upsertOtpVerification({
      email: cleanEmail,
      pending_name: params.name.trim(),
      pending_password_hash: passwordHash,
      otp_hash: otpHash,
      expires_at: expiresAt,
      cooldownMs: OTP_COOLDOWN_MS,
    });
    if (!stored) {
      throw new AuthServiceError("Please wait before requesting a new verification code.", 429);
    }

    await emailService.sendOtpEmail({
      to: cleanEmail,
      name: params.name.trim(),
      otpCode,
      expiresMinutes: 10,
    });

    return {
      requiresOtp: true,
      email: cleanEmail,
      cooldownSeconds: 60,
      message: "A 6-digit verification code has been sent to your email.",
    };
  },

  /**
   * Verifies the 6-digit OTP code (enforcing 10-minute TTL and max 5 attempts)
   * and completes account creation (or links local password onto an existing Google user).
   */
  async verifyOtp(params: {
    email: string;
    otp: string;
  }): Promise<{ token: string; user: SanitizedUser }> {
    const cleanEmail = params.email.trim().toLowerCase();
    const record = await userRepository.findActiveOtp(cleanEmail);

    if (!record) {
      throw new AuthServiceError(
        "Verification code is missing or has expired. Please sign up or request a new code.",
        400
      );
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await userRepository.deleteOtpVerification(record.id, record.otp_hash);
      throw new AuthServiceError(
        "Too many failed verification attempts. Please request a new code.",
        429
      );
    }

    const candidateHash = hashOtp(cleanEmail, params.otp);
    const matches = crypto.timingSafeEqual(
      Buffer.from(candidateHash, "hex"),
      Buffer.from(record.otp_hash, "hex")
    );

    if (!matches) {
      const nextAttempts = await userRepository.incrementOtpAttempt(record.id, record.otp_hash);
      if (nextAttempts === null) {
        throw new AuthServiceError("Verification code changed or expired. Please use the latest code.", 400);
      }
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await userRepository.deleteOtpVerification(record.id, record.otp_hash);
        throw new AuthServiceError(
          "Too many failed verification attempts (max 5). Please register or request a new code.",
          429
        );
      }
      const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
      throw new AuthServiceError(
        `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        400
      );
    }

    // Complete registration & consume OTP inside a single ACID transaction
    const userRecord = await userRepository.finalizeVerifiedSignup({
      id: record.id,
      otpHash: candidateHash,
      maxAttempts: OTP_MAX_ATTEMPTS,
    });

    if (!userRecord) {
      throw new AuthServiceError("Verification code was already consumed or expired.", 400);
    }

    const sanitized = sanitizeUser(userRecord);
    const token = signSessionToken(userRecord);
    return { token, user: sanitized };
  },

  /**
   * Resends a fresh 6-digit OTP respecting a strict 60-second cooldown window.
   */
  async resendOtp(email: string): Promise<{ cooldownSeconds: number; message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const record = await userRepository.findActiveOtp(cleanEmail);
    if (!record) {
      throw new AuthServiceError(
        "No active signup session found for this email. Please submit the signup form again.",
        404
      );
    }

    const elapsedMs = Date.now() - new Date(record.last_sent_at).getTime();
    if (elapsedMs < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
      throw new AuthServiceError(
        `Please wait ${waitSec} seconds before requesting another code.`,
        429
      );
    }

    const otpCode = generateNumericOtp();
    const otpHash = hashOtp(cleanEmail, otpCode);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

    const stored = await userRepository.upsertOtpVerification({
      email: cleanEmail,
      pending_name: record.pending_name,
      pending_password_hash: record.pending_password_hash,
      otp_hash: otpHash,
      expires_at: expiresAt,
      cooldownMs: OTP_COOLDOWN_MS,
      previous: record,
    });
    if (!stored) {
      throw new AuthServiceError("The signup session changed. Use the latest code or try again shortly.", 429);
    }

    await emailService.sendOtpEmail({
      to: cleanEmail,
      name: record.pending_name,
      otpCode,
      expiresMinutes: 10,
    });

    return {
      cooldownSeconds: 60,
      message: "A fresh 6-digit verification code has been dispatched.",
    };
  },

  async authenticate(user: UserRecord): Promise<{ token: string; user: SanitizedUser }> {
    const token = signSessionToken(user);
    return { token, user: sanitizeUser(user) };
  },

  /**
   * Exchanges Google OAuth 2.0 authorization code for user profile and signs in / links account.
   */
  async authenticateWithGoogleCode(code: string): Promise<{ token: string; user: SanitizedUser }> {
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
      throw new AuthServiceError(
        "Google Sign-In is not configured on this server.",
        503,
        "not_configured"
      );
    }

    let tokenRes: globalThis.Response;
    try {
      tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: config.GOOGLE_CLIENT_ID,
          client_secret: config.GOOGLE_CLIENT_SECRET,
          redirect_uri: config.GOOGLE_REDIRECT_URI,
          grant_type: "authorization_code",
        }),
        signal: AbortSignal.timeout(10000),
      });
    } catch (err: any) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      console.error("[Google OAuth Token Fetch Error]:", err?.message || err);
      throw new AuthServiceError(
        isTimeout
          ? "Google authentication timed out. Please try signing in again."
          : "Unable to reach Google authentication servers. Please check your internet connection.",
        isTimeout ? 504 : 502,
        isTimeout ? "network_timeout" : "network_error"
      );
    }

    if (!tokenRes.ok) {
      const tokenErr = (await tokenRes.json().catch(() => null)) as {
        error?: string;
        error_description?: string;
      } | null;
      const errCode = tokenErr?.error || "token_exchange_failed";
      console.error(
        `[Google OAuth Token Exchange Failed] status=${tokenRes.status} error=${errCode}`
      );

      if (errCode === "redirect_uri_mismatch") {
        throw new AuthServiceError(
          "Google OAuth configuration error: Redirect URI mismatch. Ensure GOOGLE_REDIRECT_URI matches Google Cloud Console.",
          500,
          "redirect_uri_mismatch"
        );
      }
      if (errCode === "invalid_client" || errCode === "unauthorized_client") {
        throw new AuthServiceError(
          "Google OAuth configuration error: Invalid OAuth client credentials on server.",
          500,
          "invalid_client"
        );
      }
      if (errCode === "invalid_grant") {
        throw new AuthServiceError(
          "Google sign-in authorization expired or was already used. Please try again.",
          401,
          "invalid_grant"
        );
      }

      throw new AuthServiceError(
        "Failed to verify authorization with Google. Please try again.",
        401,
        "token_exchange_failed"
      );
    }

    let tokenData: { access_token?: string };
    try {
      tokenData = (await tokenRes.json()) as { access_token?: string };
    } catch {
      throw new AuthServiceError(
        "Received an invalid token response from Google. Please try again.",
        502,
        "invalid_provider_response"
      );
    }

    if (!tokenData.access_token) {
      throw new AuthServiceError(
        "Google OAuth did not issue an access token. Please try again.",
        401,
        "token_exchange_failed"
      );
    }

    let profileRes: globalThis.Response;
    try {
      profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
    } catch (err: any) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      console.error("[Google UserInfo Fetch Error]:", err?.message || err);
      throw new AuthServiceError(
        isTimeout
          ? "Timed out fetching your Google profile. Please try again."
          : "Unable to fetch your Google profile due to a network error.",
        isTimeout ? 504 : 502,
        isTimeout ? "network_timeout" : "network_error"
      );
    }

    if (!profileRes.ok) {
      throw new AuthServiceError(
        "Failed to retrieve your verified Google profile.",
        401,
        "profile_fetch_failed"
      );
    }

    let profile: {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    try {
      profile = (await profileRes.json()) as typeof profile;
    } catch {
      throw new AuthServiceError(
        "Received an invalid profile payload from Google.",
        502,
        "invalid_provider_response"
      );
    }

    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      throw new AuthServiceError(
        "Your Google account does not have a verified email address.",
        403,
        "email_unverified"
      );
    }

    return this.findOrLinkGoogleAccount({
      googleId: profile.sub,
      email: profile.email,
      name: profile.name || profile.email.split("@")[0],
      avatarUrl: profile.picture || "",
    });
  },

  /**
   * Automatically links a verified Google identity onto an existing local account (or creates a new one)
   * without causing duplicate-key errors. Bypasses OTP because Google has already verified the email.
   */
  async findOrLinkGoogleAccount(params: {
    googleId: string;
    email: string;
    name: string;
    avatarUrl?: string;
  }): Promise<{ token: string; user: SanitizedUser }> {
    const cleanEmail = params.email.trim().toLowerCase();

    let existing = await userRepository.findUserByGoogleId(params.googleId);
    if (!existing) {
      existing = await userRepository.findUserByEmail(cleanEmail);
      if (existing?.google_id && existing.google_id !== params.googleId) {
        throw new AuthServiceError(
          "This email address is already linked to a different Google account.",
          409,
          "account_conflict"
        );
      }
    }

    let finalRecord;
    if (existing) {
      finalRecord = await userRepository.linkGoogleToUser(
        existing.id,
        params.googleId,
        params.avatarUrl
      );
    } else {
      finalRecord = await userRepository.createUser({
        name: params.name.trim(),
        email: cleanEmail,
        password_hash: null,
        google_id: params.googleId,
        avatar_url: params.avatarUrl || "",
        is_email_verified: true,
        auth_provider: "google",
      });
    }

    if (!finalRecord) {
      throw new AuthServiceError(
        "Unable to create or link Google account.",
        500,
        "account_link_failed"
      );
    }

    const sanitized = sanitizeUser(finalRecord);
    const token = signSessionToken(finalRecord);
    return { token, user: sanitized };
  },

  async getUserSummary(userId: string): Promise<{ stats: UserStats }> {
    const stats = await userRepository.getUserSummaryStats(userId);
    return { stats };
  },

  async updateProfile(
    userId: string,
    updates: { name?: string; bio?: string; avatar_url?: string }
  ): Promise<SanitizedUser> {
    const updated = await userRepository.updateProfile(userId, updates);
    if (!updated) {
      throw new AuthServiceError("User not found.", 404);
    }
    return sanitizeUser(updated);
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<string> {
    const user = await userRepository.findUserById(userId);
    if (!user) {
      throw new AuthServiceError("User not found.", 404);
    }

    if (!user.password_hash) {
      throw new AuthServiceError(
        "This account uses Google Sign-In without a local password.",
        400
      );
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      throw new AuthServiceError("Current password is incorrect.", 400);
    }

    const password_hash = await bcrypt.hash(newPassword, 10);
    if (!(await userRepository.updatePassword(userId, password_hash, user.password_hash))) {
      throw new AuthServiceError("Your password changed during this request. Sign in again.", 409);
    }
    return signSessionToken({ ...user, password_hash });
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    const message =
      "If an account with this email exists, a password reset token has been sent.";
    const user = await userRepository.findUserByEmail(email.trim().toLowerCase());
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashResetToken(token);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await userRepository.invalidateAndCreatePasswordReset(user.id, tokenHash, expiresAt);

      await emailService.sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetToken: token,
        expiresMinutes: 60,
      });
    }

    return { message };
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const resetRecord = await userRepository.findPasswordReset(hashResetToken(token));
    if (!resetRecord) {
      throw new AuthServiceError("This password reset token is invalid or has already been used.", 400);
    }

    if (new Date(resetRecord.expires_at).getTime() < Date.now()) {
      throw new AuthServiceError("This password reset token has expired. Please request a new one.", 400);
    }

    const password_hash = await bcrypt.hash(newPassword, 10);
    if (!(await userRepository.consumePasswordReset(resetRecord.id, password_hash))) {
      throw new AuthServiceError("This password reset token has expired or has already been used.", 400);
    }
  },
};
