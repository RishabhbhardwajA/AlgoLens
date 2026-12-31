import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AuthProvider } from "../types/index.js";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    googleId: text("google_id").unique(),
    bio: text("bio").notNull().default(""),
    avatarUrl: text("avatar_url").notNull().default(""),
    role: text("role").notNull().default("student"),
    isEmailVerified: boolean("is_email_verified").notNull().default(false),
    authProvider: text("auth_provider").$type<AuthProvider>().notNull().default("local"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_users_email_lower_uidx").on(sql`lower(${table.email})`),
    index("idx_users_google_id").on(table.googleId),
  ]
);

export const otpVerifications = pgTable(
  "otp_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull().unique(),
    pendingName: text("pending_name").notNull(),
    pendingPasswordHash: text("pending_password_hash").notNull(),
    otpHash: text("otp_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_otp_email_lower_uidx").on(sql`lower(${table.email})`),
    index("idx_otp_expires_at").on(table.expiresAt),
  ]
);

export const userBookmarks = pgTable(
  "user_bookmarks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    algorithmId: text("algorithm_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_bookmarks_user_algo").on(table.userId, table.algorithmId),
    index("idx_bookmarks_user_created").on(table.userId, sql`${table.createdAt} DESC`),
  ]
);

export const userProgress = pgTable(
  "user_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    algorithmId: text("algorithm_id").notNull(),
    completed: boolean("completed").notNull().default(false),
    quizScore: integer("quiz_score").notNull().default(0),
    stepsExplored: integer("steps_explored").notNull().default(0),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_progress_user_algo").on(table.userId, table.algorithmId),
    index("idx_progress_user").on(table.userId),
  ]
);

export const savedSnippets = pgTable(
  "saved_snippets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    code: text("code").notNull(),
    inputData: text("input_data").notNull().default(""),
    inputDataJson: jsonb("input_data_json").$type<unknown | null>(),
    algorithmCategory: text("algorithm_category").notNull().default("custom"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_snippets_user_updated").on(table.userId, sql`${table.updatedAt} DESC`),
    index("idx_snippets_input_json_gin").using("gin", table.inputDataJson),
  ]
);

export const passwordResets = pgTable(
  "password_resets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    used: boolean("used").notNull().default(false),
  },
  (table) => [
    index("idx_resets_user_active").on(table.userId, table.used),
    index("idx_resets_expires_at").on(table.expiresAt),
  ]
);

export const userChallengeAttempts = pgTable(
  "user_challenge_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    algorithmId: text("algorithm_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    challengeType: text("challenge_type").notNull(),
    selectedOption: text("selected_option").notNull(),
    correctOption: text("correct_option").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    xpEarned: integer("xp_earned").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_challenges_user_created").on(table.userId, sql`${table.createdAt} DESC`),
    index("idx_challenges_user_algo_type").on(table.userId, table.algorithmId, table.challengeType),
  ]
);

export const bookmarkedTraces = pgTable(
  "bookmarked_traces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    algorithmId: text("algorithm_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    stepSnapshot: jsonb("step_snapshot").$type<Record<string, unknown>>().notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_trace_bookmarks_user_created").on(table.userId, sql`${table.createdAt} DESC`),
    index("idx_trace_bookmarks_snapshot_gin").using("gin", table.stepSnapshot),
  ]
);

export const aiUsageDaily = pgTable(
  "ai_usage_daily",
  {
    day: text("day").notNull(),
    scope: text("scope").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.scope] }),
    index("idx_ai_usage_day").on(table.day),
  ]
);

export const geminiHistory = pgTable(
  "gemini_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"tutor" | "edge_cases">().notNull(),
    algorithmId: text("algorithm_id").notNull(),
    stepLine: integer("step_line"),
    promptQuery: text("prompt_query").notNull().default(""),
    requestContext: jsonb("request_context").$type<Record<string, unknown>>().notNull().default({}),
    responsePayload: jsonb("response_payload").$type<Record<string, unknown>>().notNull(),
    source: text("source").$type<"gemini" | "deterministic-fallback">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_gemini_history_user_created").on(table.userId, sql`${table.createdAt} DESC`),
    index("idx_gemini_history_user_algo_kind").on(
      table.userId,
      table.algorithmId,
      table.kind,
      sql`${table.createdAt} DESC`
    ),
    index("idx_gemini_history_response_gin").using("gin", table.responsePayload),
  ]
);

export const customTestCases = pgTable(
  "custom_test_cases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    algorithmId: text("algorithm_id").notNull(),
    title: text("title").notNull(),
    inputPayload: jsonb("input_payload").$type<unknown>().notNull(),
    inputRaw: text("input_raw").notNull(),
    adversarialReason: text("adversarial_reason").notNull().default(""),
    expectedBehavior: text("expected_behavior").notNull().default(""),
    source: text("source").$type<"user" | "gemini">().notNull().default("user"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_custom_cases_user_algo_updated").on(
      table.userId,
      table.algorithmId,
      sql`${table.updatedAt} DESC`
    ),
    index("idx_custom_cases_input_gin").using("gin", table.inputPayload),
  ]
);

export const executions = pgTable("executions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").notNull(),
  key: uuid("submission_key").notNull(),
  fingerprint: text("fingerprint").notNull(),
  language: text("language").notNull(),
  mode: text("mode").notNull(),
  status: text("status").notNull().default("QUEUED"),
  attempts: integer("attempts").notNull().default(0),
  payload: jsonb("payload"),
  result: jsonb("result"),
  error: text("error"),
  lease: uuid("lease"),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  available: timestamp("available", { withTimezone: true }).defaultNow().notNull(),
  submitted: timestamp("submitted", { withTimezone: true }).defaultNow().notNull(),
  started: timestamp("started", { withTimezone: true }),
  finished: timestamp("finished", { withTimezone: true }),
  deadline: timestamp("deadline", { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex("execution_submission").on(t.userId, t.key),
  index("execution_history").on(t.userId, t.submitted, t.id),
  index("execution_dispatch").on(t.status, t.available),
  index("execution_retention").on(t.finished),
]);

export const dbSchema = {
  executions,
  users,
  otpVerifications,
  userBookmarks,
  userProgress,
  savedSnippets,
  passwordResets,
  userChallengeAttempts,
  bookmarkedTraces,
  aiUsageDaily,
  geminiHistory,
  customTestCases,
};
