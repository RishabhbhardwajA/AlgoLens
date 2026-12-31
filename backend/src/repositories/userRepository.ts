import { and, desc, eq, gt, isNull, lt, lte, sql } from "drizzle-orm";
import { getDb } from "../db/connection.js";
import {
  users,
  otpVerifications,
  userBookmarks,
  userProgress,
  savedSnippets,
  passwordResets,
  userChallengeAttempts,
  bookmarkedTraces,
  customTestCases,
} from "../db/schema.js";
import type { IUserRepository } from "./contracts.js";
import type {
  AuthProvider,
  UserRecord,
  SanitizedUser,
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
} from "../types/index.js";

function toIso(d: Date | string): string {
  return d instanceof Date ? d.toISOString() : String(d);
}

function safeParseJson(raw: string): unknown | null {
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function toJsonbObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { raw };
  }
}

function mapUserRow(row: typeof users.$inferSelect): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    password_hash: row.passwordHash ?? null,
    google_id: row.googleId ?? null,
    bio: row.bio || "",
    avatar_url: row.avatarUrl || "",
    role: row.role || "student",
    is_email_verified: row.isEmailVerified ? 1 : 0,
    auth_provider: row.authProvider,
    created_at: toIso(row.createdAt),
    updated_at: toIso(row.updatedAt),
  };
}

function mapProgressRow(row: typeof userProgress.$inferSelect): ProgressRecord {
  return {
    id: row.id,
    user_id: row.userId,
    algorithm_id: row.algorithmId,
    completed: row.completed ? 1 : 0,
    quiz_score: row.quizScore,
    steps_explored: row.stepsExplored,
    last_accessed_at: toIso(row.lastAccessedAt),
  };
}

function mapSnippetRow(row: typeof savedSnippets.$inferSelect): SnippetRecord {
  return {
    id: row.id,
    user_id: row.userId,
    title: row.title,
    code: row.code,
    input_data: row.inputData || "",
    algorithm_category: row.algorithmCategory || "custom",
    created_at: toIso(row.createdAt),
    updated_at: toIso(row.updatedAt),
  };
}

function mapChallengeRow(row: typeof userChallengeAttempts.$inferSelect): ChallengeAttemptRecord {
  return {
    id: row.id,
    user_id: row.userId,
    algorithm_id: row.algorithmId,
    step_index: row.stepIndex,
    challenge_type: row.challengeType,
    selected_option: row.selectedOption,
    correct_option: row.correctOption,
    is_correct: row.isCorrect ? 1 : 0,
    xp_earned: row.xpEarned,
    created_at: toIso(row.createdAt),
  };
}

function mapTraceBookmarkRow(row: typeof bookmarkedTraces.$inferSelect): BookmarkedTraceRecord {
  return {
    id: row.id,
    user_id: row.userId,
    algorithm_id: row.algorithmId,
    step_index: row.stepIndex,
    step_snapshot:
      typeof row.stepSnapshot === "string" ? row.stepSnapshot : JSON.stringify(row.stepSnapshot),
    note: row.note || "",
    created_at: toIso(row.createdAt),
  };
}

function mapCustomCaseRow(row: typeof customTestCases.$inferSelect): CustomTestCaseRecord {
  return {
    id: row.id,
    user_id: row.userId,
    algorithm_id: row.algorithmId,
    title: row.title,
    input_payload: row.inputPayload,
    input_raw: row.inputRaw,
    adversarial_reason: row.adversarialReason || "",
    expected_behavior: row.expectedBehavior || "",
    source: row.source,
    created_at: toIso(row.createdAt),
    updated_at: toIso(row.updatedAt),
  };
}

function mapOtpRow(row: typeof otpVerifications.$inferSelect): OtpVerificationRecord {
  return {
    id: row.id,
    email: row.email,
    pending_name: row.pendingName,
    pending_password_hash: row.pendingPasswordHash,
    otp_hash: row.otpHash,
    attempts: row.attempts,
    expires_at: toIso(row.expiresAt),
    last_sent_at: toIso(row.lastSentAt),
    created_at: toIso(row.createdAt),
  };
}

export function sanitizeUser(user: UserRecord): SanitizedUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    bio: user.bio || "",
    avatar_url: user.avatar_url || "",
    role: user.role || "student",
    is_email_verified: Boolean(user.is_email_verified),
    auth_provider: user.auth_provider || "local",
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export const userRepository: IUserRepository = {
  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const db = await getDb();
    const clean = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${clean}`)
      .limit(1);
    return rows[0] ? mapUserRow(rows[0]) : null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ? mapUserRow(rows[0]) : null;
  },

  async findUserByGoogleId(googleId: string): Promise<UserRecord | null> {
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.googleId, googleId)).limit(1);
    return rows[0] ? mapUserRow(rows[0]) : null;
  },

  async createUser(params): Promise<UserRecord> {
    const db = await getDb();
    const now = new Date();
    const rows = await db
      .insert(users)
      .values({
        name: params.name.trim(),
        email: params.email.trim().toLowerCase(),
        passwordHash: params.password_hash,
        googleId: params.google_id ?? null,
        avatarUrl: params.avatar_url ?? "",
        isEmailVerified: Boolean(params.is_email_verified),
        authProvider: params.auth_provider ?? "local",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return mapUserRow(rows[0]);
  },

  async linkGoogleToUser(
    userId: string,
    googleId: string,
    avatarUrl?: string
  ): Promise<UserRecord | null> {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const existing = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!existing[0]) return null;

      const row = existing[0];
      const nextProvider: AuthProvider = row.passwordHash ? "both" : "google";
      const nextAvatar = row.avatarUrl || avatarUrl || "";

      const updated = await tx
        .update(users)
        .set({
          googleId,
          isEmailVerified: true,
          authProvider: nextProvider,
          avatarUrl: nextAvatar,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      return updated[0] ? mapUserRow(updated[0]) : null;
    });
  },

  async linkLocalPasswordToUser(
    userId: string,
    name: string,
    passwordHash: string
  ): Promise<UserRecord | null> {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const existing = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!existing[0]) return null;

      const row = existing[0];
      const nextProvider: AuthProvider = row.googleId ? "both" : "local";

      const updated = await tx
        .update(users)
        .set({
          name: name.trim() || row.name,
          passwordHash,
          isEmailVerified: true,
          authProvider: nextProvider,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      return updated[0] ? mapUserRow(updated[0]) : null;
    });
  },

  async updateProfile(
    id: string,
    updates: { name?: string; bio?: string; avatar_url?: string }
  ): Promise<UserRecord | null> {
    const db = await getDb();
    const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing[0]) return null;

    const current = existing[0];
    const updated = await db
      .update(users)
      .set({
        name: updates.name !== undefined ? updates.name.trim() : current.name,
        bio: updates.bio !== undefined ? updates.bio.trim() : current.bio,
        avatarUrl: updates.avatar_url !== undefined ? updates.avatar_url.trim() : current.avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();

    return updated[0] ? mapUserRow(updated[0]) : null;
  },

  async updatePassword(id: string, passwordHash: string, expectedHash: string): Promise<boolean> {
    const db = await getDb();
    const rows = await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(and(eq(users.id, id), eq(users.passwordHash, expectedHash)))
      .returning({ id: users.id });
    return rows.length > 0;
  },

  async getUserSummaryStats(userId: string): Promise<UserStats> {
    const db = await getDb();
    const result = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM user_bookmarks WHERE user_id = ${userId}) AS bookmarks_count,
        (SELECT COUNT(*)::int FROM user_progress WHERE user_id = ${userId} AND completed = true) AS completed_count,
        (SELECT COUNT(*)::int FROM user_progress WHERE user_id = ${userId} AND quiz_score > 0) AS quizzes_attempted,
        (SELECT COUNT(*)::int FROM saved_snippets WHERE user_id = ${userId}) AS snippets_count
    `);
    const row = (result.rows?.[0] || {}) as Record<string, unknown>;
    return {
      bookmarksCount: Number(row.bookmarks_count || 0),
      completedCount: Number(row.completed_count || 0),
      snippetsCount: Number(row.snippets_count || 0),
      quizzesAttempted: Number(row.quizzes_attempted || 0),
    };
  },

  // Bookmarks
  async getBookmarks(userId: string): Promise<string[]> {
    const db = await getDb();
    const rows = await db
      .select({ algorithmId: userBookmarks.algorithmId })
      .from(userBookmarks)
      .where(eq(userBookmarks.userId, userId))
      .orderBy(desc(userBookmarks.createdAt));
    return rows.map((r) => r.algorithmId);
  },

  async addBookmark(userId: string, algorithmId: string): Promise<boolean> {
    const db = await getDb();
    await db
      .insert(userBookmarks)
      .values({ userId, algorithmId, createdAt: new Date() })
      .onConflictDoNothing({ target: [userBookmarks.userId, userBookmarks.algorithmId] });
    return true;
  },

  async removeBookmark(userId: string, algorithmId: string): Promise<boolean> {
    const db = await getDb();
    const rows = await db
      .delete(userBookmarks)
      .where(and(eq(userBookmarks.userId, userId), eq(userBookmarks.algorithmId, algorithmId)))
      .returning({ id: userBookmarks.id });
    return rows.length > 0;
  },

  // Progress (Atomic single-round-trip UPSERT — eliminates check-then-act race)
  async getProgress(userId: string): Promise<ProgressRecord[]> {
    const db = await getDb();
    const rows = await db
      .select()
      .from(userProgress)
      .where(eq(userProgress.userId, userId));
    return rows.map(mapProgressRow);
  },

  async recordProgress(
    userId: string,
    algorithmId: string,
    updates: { completed?: boolean; quiz_score?: number; steps_explored?: number }
  ): Promise<ProgressRecord> {
    const db = await getDb();
    const now = new Date();
    const initialCompleted = Boolean(updates.completed);
    const initialQuizScore = updates.quiz_score ?? 0;
    const stepsDelta = updates.steps_explored ?? 0;

    const rows = await db
      .insert(userProgress)
      .values({
        userId,
        algorithmId,
        completed: initialCompleted,
        quizScore: initialQuizScore,
        stepsExplored: stepsDelta,
        lastAccessedAt: now,
      })
      .onConflictDoUpdate({
        target: [userProgress.userId, userProgress.algorithmId],
        set: {
          completed:
            updates.completed !== undefined
              ? Boolean(updates.completed)
              : sql`${userProgress.completed}`,
          quizScore:
            updates.quiz_score !== undefined
              ? sql`GREATEST(${userProgress.quizScore}, ${updates.quiz_score})`
              : sql`${userProgress.quizScore}`,
          stepsExplored:
            updates.steps_explored !== undefined
              ? sql`${userProgress.stepsExplored} + ${updates.steps_explored}`
              : sql`${userProgress.stepsExplored}`,
          lastAccessedAt: now,
        },
      })
      .returning();

    return mapProgressRow(rows[0]);
  },

  // Snippets (Dual text + GIN-indexed JSONB for input_data)
  async getSnippets(userId: string): Promise<SnippetRecord[]> {
    const db = await getDb();
    const rows = await db
      .select()
      .from(savedSnippets)
      .where(eq(savedSnippets.userId, userId))
      .orderBy(desc(savedSnippets.updatedAt));
    return rows.map(mapSnippetRow);
  },

  async createSnippet(
    userId: string,
    data: { title: string; code: string; input_data?: string; algorithm_category?: string }
  ): Promise<SnippetRecord> {
    const db = await getDb();
    const now = new Date();
    const rawInput = data.input_data || "";
    const rows = await db
      .insert(savedSnippets)
      .values({
        userId,
        title: data.title.trim(),
        code: data.code,
        inputData: rawInput,
        inputDataJson: safeParseJson(rawInput),
        algorithmCategory: data.algorithm_category || "custom",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return mapSnippetRow(rows[0]);
  },

  async deleteSnippet(userId: string, snippetId: string): Promise<boolean> {
    const db = await getDb();
    const rows = await db
      .delete(savedSnippets)
      .where(and(eq(savedSnippets.id, snippetId), eq(savedSnippets.userId, userId)))
      .returning({ id: savedSnippets.id });
    return rows.length > 0;
  },

  // Password Resets
  async invalidateAndCreatePasswordReset(
    userId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<void> {
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx
        .update(passwordResets)
        .set({ used: true })
        .where(and(eq(passwordResets.userId, userId), eq(passwordResets.used, false)));

      await tx.insert(passwordResets).values({
        userId,
        token: tokenHash,
        expiresAt,
        used: false,
      });
    });
  },

  async invalidateUserPasswordResets(userId: string): Promise<void> {
    const db = await getDb();
    await db
      .update(passwordResets)
      .set({ used: true })
      .where(and(eq(passwordResets.userId, userId), eq(passwordResets.used, false)));
  },

  async createPasswordReset(userId: string, tokenHash: string, expiresAt: string): Promise<void> {
    const db = await getDb();
    await db.insert(passwordResets).values({
      userId,
      token: tokenHash,
      expiresAt: new Date(expiresAt),
      used: false,
    });
  },

  async findPasswordReset(tokenHash: string): Promise<PasswordResetRecord | null> {
    const db = await getDb();
    const rows = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.token, tokenHash), eq(passwordResets.used, false)))
      .limit(1);
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: r.id,
      user_id: r.userId,
      token: r.token,
      expires_at: toIso(r.expiresAt),
      used: r.used ? 1 : 0,
    };
  },

  async consumePasswordReset(id: string, passwordHash: string): Promise<boolean> {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [reset] = await tx
        .update(passwordResets)
        .set({ used: true })
        .where(and(eq(passwordResets.id, id), eq(passwordResets.used, false), gt(passwordResets.expiresAt, new Date())))
        .returning({ userId: passwordResets.userId });

      if (!reset) return false;

      await tx.update(users).set({
        passwordHash,
        authProvider: sql`case when ${users.googleId} is null then 'local' else 'both' end`,
        updatedAt: new Date(),
      }).where(eq(users.id, reset.userId));
      return true;
    });
  },

  // Email OTP Verification
  async purgeExpiredOtps(): Promise<void> {
    const db = await getDb();
    await db.delete(otpVerifications).where(lte(otpVerifications.expiresAt, new Date()));
  },

  async findActiveOtp(email: string): Promise<OtpVerificationRecord | null> {
    const db = await getDb();
    const clean = email.trim().toLowerCase();
    const now = new Date();
    const rows = await db
      .select()
      .from(otpVerifications)
      .where(and(sql`lower(${otpVerifications.email}) = ${clean}`, sql`${otpVerifications.expiresAt} > ${now}`))
      .limit(1);
    return rows[0] ? mapOtpRow(rows[0]) : null;
  },

  async upsertOtpVerification(params): Promise<boolean> {
    const db = await getDb();
    const cleanEmail = params.email.trim().toLowerCase();
    const now = new Date();
    const values = {
      pendingName: params.pending_name.trim(),
      pendingPasswordHash: params.pending_password_hash,
      otpHash: params.otp_hash,
      attempts: 0,
      expiresAt: new Date(params.expires_at),
      lastSentAt: now,
    };
    const cooldownElapsed = lte(otpVerifications.lastSentAt, new Date(now.getTime() - params.cooldownMs));

    if (params.previous) {
      const rows = await db.update(otpVerifications).set(values).where(and(
        eq(otpVerifications.id, params.previous.id),
        eq(otpVerifications.otpHash, params.previous.otp_hash),
        gt(otpVerifications.expiresAt, now),
        cooldownElapsed
      )).returning({ id: otpVerifications.id });
      return rows.length > 0;
    }

    const rows = await db
      .insert(otpVerifications)
      .values({
        ...values,
        email: cleanEmail,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: otpVerifications.email,
        set: values,
        setWhere: cooldownElapsed,
      })
      .returning();

    return rows.length > 0;
  },

  async incrementOtpAttempt(id: string, otpHash: string): Promise<number | null> {
    const db = await getDb();
    const rows = await db
      .update(otpVerifications)
      .set({ attempts: sql`${otpVerifications.attempts} + 1` })
      .where(and(eq(otpVerifications.id, id), eq(otpVerifications.otpHash, otpHash), gt(otpVerifications.expiresAt, new Date())))
      .returning({ attempts: otpVerifications.attempts });
    return rows[0]?.attempts ?? null;
  },

  async deleteOtpVerification(id: string, otpHash: string): Promise<void> {
    const db = await getDb();
    await db
      .delete(otpVerifications)
      .where(and(eq(otpVerifications.id, id), eq(otpVerifications.otpHash, otpHash)));
  },

  async finalizeVerifiedSignup(params: {
    id: string;
    otpHash: string;
    maxAttempts: number;
  }): Promise<UserRecord | null> {
    const db = await getDb();
    return db.transaction(async (tx) => {
      const [otp] = await tx
        .delete(otpVerifications)
        .where(and(
          eq(otpVerifications.id, params.id),
          eq(otpVerifications.otpHash, params.otpHash),
          gt(otpVerifications.expiresAt, new Date()),
          lt(otpVerifications.attempts, params.maxAttempts)
        ))
        .returning();
      if (!otp) {
        return null;
      }
      const cleanEmail = otp.email.trim().toLowerCase();

      const existing = await tx
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${cleanEmail}`)
        .limit(1);

      const now = new Date();
      if (existing[0]) {
        const current = existing[0];
        const nextProvider: AuthProvider = current.googleId ? "both" : "local";
        const updated = await tx
          .update(users)
          .set({
            name: otp.pendingName || current.name,
            passwordHash: otp.pendingPasswordHash,
            isEmailVerified: true,
            authProvider: nextProvider,
            updatedAt: now,
          })
          .where(and(eq(users.id, current.id), isNull(users.passwordHash)))
          .returning();
        return updated[0] ? mapUserRow(updated[0]) : null;
      }

      const inserted = await tx
        .insert(users)
        .values({
          name: otp.pendingName,
          email: cleanEmail,
          passwordHash: otp.pendingPasswordHash,
          googleId: null,
          avatarUrl: "",
          isEmailVerified: true,
          authProvider: "local",
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      return inserted[0] ? mapUserRow(inserted[0]) : null;
    });
  },

  // Challenge Attempts & Weak Topic Analytics
  async recordChallengeAttempt(userId, data): Promise<ChallengeAttemptRecord> {
    const db = await getDb();
    const rows = await db
      .insert(userChallengeAttempts)
      .values({
        userId,
        algorithmId: data.algorithmId.trim(),
        stepIndex: data.stepIndex,
        challengeType: data.challengeType,
        selectedOption: data.selectedOption,
        correctOption: data.correctOption,
        isCorrect: data.isCorrect,
        xpEarned: data.xpEarned,
        createdAt: new Date(),
      })
      .returning();
    return mapChallengeRow(rows[0]);
  },

  async getChallengeStats(userId: string): Promise<ChallengeStats> {
    const db = await getDb();
    const [aggRows, recentRows] = await Promise.all([
      db
        .select({
          totalAttempts: sql<number>`COUNT(*)::int`,
          totalCorrect: sql<number>`COALESCE(SUM(CASE WHEN ${userChallengeAttempts.isCorrect} THEN 1 ELSE 0 END), 0)::int`,
          totalXp: sql<number>`COALESCE(SUM(${userChallengeAttempts.xpEarned}), 0)::int`,
        })
        .from(userChallengeAttempts)
        .where(eq(userChallengeAttempts.userId, userId)),
      db
        .select()
        .from(userChallengeAttempts)
        .where(eq(userChallengeAttempts.userId, userId))
        .orderBy(desc(userChallengeAttempts.createdAt))
        .limit(15),
    ]);

    const agg = aggRows[0];
    const totalAttempts = Number(agg?.totalAttempts || 0);
    const totalCorrect = Number(agg?.totalCorrect || 0);
    const accuracyPercent = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

    return {
      totalAttempts,
      totalCorrect,
      accuracyPercent,
      totalXp: Number(agg?.totalXp || 0),
      recentAttempts: recentRows.map(mapChallengeRow),
    };
  },

  async getWeakTopicsAnalytics(userId: string): Promise<WeakTopicSummary[]> {
    const db = await getDb();
    const mistakesExpr = sql<number>`SUM(CASE WHEN ${userChallengeAttempts.isCorrect} = false THEN 1 ELSE 0 END)::int`;
    const attemptsExpr = sql<number>`COUNT(*)::int`;

    const rows = await db
      .select({
        algorithmId: userChallengeAttempts.algorithmId,
        challengeType: userChallengeAttempts.challengeType,
        attempts: attemptsExpr,
        mistakes: mistakesExpr,
      })
      .from(userChallengeAttempts)
      .where(eq(userChallengeAttempts.userId, userId))
      .groupBy(userChallengeAttempts.algorithmId, userChallengeAttempts.challengeType)
      .orderBy(desc(mistakesExpr), desc(attemptsExpr));

    const TOPIC_RECOMMENDATIONS: Record<string, string> = {
      mid_prediction: "Review midpoint integer overflow prevention and interval halving invariants.",
      branch_prediction: "Practice comparison operators and search space elimination conditions.",
      pointer_prediction: "Focus on two-pointer convergence logic and opposite-end pointer updates.",
      termination_prediction: "Review loop guard bounds (<= vs <) to catch off-by-one termination errors.",
      swap_prediction: "Trace element exchanges and partition boundary indices step-by-step.",
      return_prediction: "Trace recursive call stacks and base-case unwinding carefully.",
    };

    return rows.map((r) => {
      const attempts = Number(r.attempts);
      const mistakes = Number(r.mistakes);
      const accuracyPercent = attempts > 0 ? Math.round(((attempts - mistakes) / attempts) * 100) : 100;
      return {
        topic: r.challengeType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        algorithmId: r.algorithmId,
        attempts,
        mistakes,
        accuracyPercent,
        recommendation:
          TOPIC_RECOMMENDATIONS[r.challengeType] ||
          `Practice stepping through ${r.algorithmId} carefully with Predict mode enabled.`,
      };
    });
  },

  // Bookmarked Trace Snapshots (JSONB + GIN index)
  async getTraceBookmarks(userId: string): Promise<BookmarkedTraceRecord[]> {
    const db = await getDb();
    const rows = await db
      .select()
      .from(bookmarkedTraces)
      .where(eq(bookmarkedTraces.userId, userId))
      .orderBy(desc(bookmarkedTraces.createdAt));
    return rows.map(mapTraceBookmarkRow);
  },

  async addTraceBookmark(userId, data): Promise<BookmarkedTraceRecord> {
    const db = await getDb();
    const rows = await db
      .insert(bookmarkedTraces)
      .values({
        userId,
        algorithmId: data.algorithmId.trim(),
        stepIndex: data.stepIndex,
        stepSnapshot: toJsonbObject(data.stepSnapshot),
        note: data.note || "",
        createdAt: new Date(),
      })
      .returning();
    return mapTraceBookmarkRow(rows[0]);
  },

  async removeTraceBookmark(userId: string, bookmarkId: string): Promise<boolean> {
    const db = await getDb();
    const rows = await db
      .delete(bookmarkedTraces)
      .where(and(eq(bookmarkedTraces.id, bookmarkId), eq(bookmarkedTraces.userId, userId)))
      .returning({ id: bookmarkedTraces.id });
    return rows.length > 0;
  },

  // Custom Test Cases (JSONB + GIN index)
  async getCustomTestCases(userId: string, algorithmId?: string): Promise<CustomTestCaseRecord[]> {
    const db = await getDb();
    const whereClause = algorithmId
      ? and(
          eq(customTestCases.userId, userId),
          eq(customTestCases.algorithmId, algorithmId.trim())
        )
      : eq(customTestCases.userId, userId);

    const rows = await db
      .select()
      .from(customTestCases)
      .where(whereClause)
      .orderBy(desc(customTestCases.updatedAt));
    return rows.map(mapCustomCaseRow);
  },

  async createCustomTestCase(userId, data): Promise<CustomTestCaseRecord> {
    const db = await getDb();
    const now = new Date();
    const parsedJson =
      data.inputPayload !== undefined
        ? data.inputPayload
        : safeParseJson(data.inputRaw) ?? { raw: data.inputRaw };

    const rows = await db
      .insert(customTestCases)
      .values({
        userId,
        algorithmId: data.algorithmId.trim(),
        title: data.title.trim(),
        inputPayload: parsedJson,
        inputRaw: data.inputRaw,
        adversarialReason: data.adversarialReason || "",
        expectedBehavior: data.expectedBehavior || "",
        source: data.source || "user",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return mapCustomCaseRow(rows[0]);
  },

  async deleteCustomTestCase(userId: string, testCaseId: string): Promise<boolean> {
    const db = await getDb();
    const rows = await db
      .delete(customTestCases)
      .where(and(eq(customTestCases.id, testCaseId), eq(customTestCases.userId, userId)))
      .returning({ id: customTestCases.id });
    return rows.length > 0;
  },
};
