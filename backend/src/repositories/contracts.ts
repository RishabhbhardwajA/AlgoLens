import type {
  AuthProvider,
  UserRecord,
  OtpVerificationRecord,
  ProgressRecord,
  SnippetRecord,
  PasswordResetRecord,
  ChallengeAttemptRecord,
  ChallengeStats,
  BookmarkedTraceRecord,
  WeakTopicSummary,
  UserStats,
  CustomTestCaseRecord,
  GeminiHistoryRecord,
} from "../types/index.js";

export interface IUserRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByGoogleId(googleId: string): Promise<UserRecord | null>;
  createUser(params: {
    name: string;
    email: string;
    password_hash: string | null;
    google_id?: string | null;
    avatar_url?: string;
    is_email_verified?: boolean;
    auth_provider?: AuthProvider;
  }): Promise<UserRecord>;
  linkGoogleToUser(userId: string, googleId: string, avatarUrl?: string): Promise<UserRecord | null>;
  linkLocalPasswordToUser(
    userId: string,
    name: string,
    passwordHash: string
  ): Promise<UserRecord | null>;
  updateProfile(
    id: string,
    updates: { name?: string; bio?: string; avatar_url?: string }
  ): Promise<UserRecord | null>;
  updatePassword(id: string, passwordHash: string, expectedHash: string): Promise<boolean>;
  getUserSummaryStats(userId: string): Promise<UserStats>;

  // Bookmarks & Progress
  getBookmarks(userId: string): Promise<string[]>;
  addBookmark(userId: string, algorithmId: string): Promise<boolean>;
  removeBookmark(userId: string, algorithmId: string): Promise<boolean>;
  getProgress(userId: string): Promise<ProgressRecord[]>;
  recordProgress(
    userId: string,
    algorithmId: string,
    updates: { completed?: boolean; quiz_score?: number; steps_explored?: number }
  ): Promise<ProgressRecord>;

  // Snippets
  getSnippets(userId: string): Promise<SnippetRecord[]>;
  createSnippet(
    userId: string,
    data: { title: string; code: string; input_data?: string; algorithm_category?: string }
  ): Promise<SnippetRecord>;
  deleteSnippet(userId: string, snippetId: string): Promise<boolean>;

  // Password Resets
  invalidateAndCreatePasswordReset(
    userId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<void>;
  invalidateUserPasswordResets(userId: string): Promise<void>;
  createPasswordReset(userId: string, tokenHash: string, expiresAt: string): Promise<void>;
  findPasswordReset(tokenHash: string): Promise<PasswordResetRecord | null>;
  consumePasswordReset(id: string, passwordHash: string): Promise<boolean>;

  // Email OTP
  purgeExpiredOtps(): Promise<void>;
  findActiveOtp(email: string): Promise<OtpVerificationRecord | null>;
  upsertOtpVerification(params: {
    email: string;
    pending_name: string;
    pending_password_hash: string;
    otp_hash: string;
    expires_at: string;
    cooldownMs: number;
    previous?: Pick<OtpVerificationRecord, "id" | "otp_hash">;
  }): Promise<boolean>;
  incrementOtpAttempt(id: string, otpHash: string): Promise<number | null>;
  deleteOtpVerification(id: string, otpHash: string): Promise<void>;
  finalizeVerifiedSignup(params: {
    id: string;
    otpHash: string;
    maxAttempts: number;
  }): Promise<UserRecord | null>;

  // Challenge Attempts & Traces
  recordChallengeAttempt(
    userId: string,
    data: {
      algorithmId: string;
      stepIndex: number;
      challengeType: string;
      selectedOption: string;
      correctOption: string;
      isCorrect: boolean;
      xpEarned: number;
    }
  ): Promise<ChallengeAttemptRecord>;
  getChallengeStats(userId: string): Promise<ChallengeStats>;
  getWeakTopicsAnalytics(userId: string): Promise<WeakTopicSummary[]>;
  getTraceBookmarks(userId: string): Promise<BookmarkedTraceRecord[]>;
  addTraceBookmark(
    userId: string,
    data: { algorithmId: string; stepIndex: number; stepSnapshot: string; note?: string }
  ): Promise<BookmarkedTraceRecord>;
  removeTraceBookmark(userId: string, bookmarkId: string): Promise<boolean>;

  // Custom Test Cases (JSONB)
  getCustomTestCases(userId: string, algorithmId?: string): Promise<CustomTestCaseRecord[]>;
  createCustomTestCase(
    userId: string,
    data: {
      algorithmId: string;
      title: string;
      inputRaw: string;
      inputPayload?: unknown;
      adversarialReason?: string;
      expectedBehavior?: string;
      source?: "user" | "gemini";
    }
  ): Promise<CustomTestCaseRecord>;
  deleteCustomTestCase(userId: string, testCaseId: string): Promise<boolean>;
}

export interface IGeminiRepository {
  reserveDailyQuota(
    userId: string | undefined,
    globalCap: number,
    userCap: number
  ): Promise<boolean>;
  saveHistory(params: {
    userId: string;
    kind: "tutor" | "edge_cases";
    algorithmId: string;
    stepLine?: number | null;
    promptQuery?: string;
    requestContext?: Record<string, unknown>;
    responsePayload: Record<string, unknown>;
    source: "gemini" | "deterministic-fallback";
  }): Promise<GeminiHistoryRecord>;
  getHistory(
    userId: string,
    options?: { algorithmId?: string; kind?: "tutor" | "edge_cases"; limit?: number }
  ): Promise<GeminiHistoryRecord[]>;
  deleteHistory(userId: string, id: string): Promise<boolean>;
}
