import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { ensureDatabaseReady, closeDatabase } from "./connection.js";
import {
  users,
  userBookmarks,
  userProgress,
  savedSnippets,
  userChallengeAttempts,
  bookmarkedTraces,
} from "./schema.js";
import type { AuthProvider } from "../types/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function safeParseJson(raw: string): unknown | null {
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseSnapshotJson(raw: string): Record<string, unknown> {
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

function isAutomatedTestEmail(email: string): boolean {
  const lower = email.toLowerCase();
  return (
    /^(testuser_|exec_tester_|brute_|google_only_|student_)/.test(lower) &&
    (lower.endsWith("@example.com") || lower.endsWith("@university.edu"))
  );
}

async function seedFromSqlite() {
  const includeTest = process.argv.includes("--include-test");
  const rootSqliteDefault = path.resolve(__dirname, "../../data/algolens.db");
  let sqlitePath = rootSqliteDefault;
  if (process.env.DATABASE_PATH) {
    const fromCwd = path.resolve(process.env.DATABASE_PATH);
    const fromRoot = path.resolve(__dirname, "../../..", process.env.DATABASE_PATH);
    sqlitePath = fs.existsSync(fromCwd) ? fromCwd : fs.existsSync(fromRoot) ? fromRoot : fromCwd;
  }

  if (!fs.existsSync(sqlitePath)) {
    console.log(`No legacy SQLite file found at ${sqlitePath}. Skipping SQLite seed.`);
    return;
  }

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  const pgDb = await ensureDatabaseReady();

  try {
    const sqliteUsers = sqlite.prepare("SELECT * FROM users").all() as Array<Record<string, any>>;
    const eligibleUsers = includeTest
      ? sqliteUsers
      : sqliteUsers.filter((u) => typeof u.email === "string" && !isAutomatedTestEmail(u.email));

    const eligibleUserIds = new Set(eligibleUsers.map((u) => String(u.id)));
    console.log(
      `Migrating ${eligibleUsers.length} user(s) from ${sqlitePath} (skipped ${sqliteUsers.length - eligibleUsers.length} test rows)...`
    );

    await pgDb.transaction(async (tx) => {
      for (const u of eligibleUsers) {
        await tx
          .insert(users)
          .values({
            id: u.id,
            name: u.name,
            email: String(u.email).trim().toLowerCase(),
            passwordHash: u.password_hash ?? null,
            googleId: u.google_id ?? null,
            bio: u.bio || "",
            avatarUrl: u.avatar_url || "",
            role: u.role || "student",
            isEmailVerified: Boolean(u.is_email_verified),
            authProvider: (u.auth_provider || "local") as AuthProvider,
            createdAt: u.created_at ? new Date(u.created_at) : new Date(),
            updatedAt: u.updated_at ? new Date(u.updated_at) : new Date(),
          })
          .onConflictDoNothing();
      }

      const bookmarks = sqlite
        .prepare("SELECT * FROM user_bookmarks")
        .all() as Array<Record<string, any>>;
      for (const b of bookmarks) {
        if (!eligibleUserIds.has(String(b.user_id))) continue;
        await tx
          .insert(userBookmarks)
          .values({
            id: b.id,
            userId: b.user_id,
            algorithmId: b.algorithm_id,
            createdAt: b.created_at ? new Date(b.created_at) : new Date(),
          })
          .onConflictDoNothing();
      }

      const progressRows = sqlite
        .prepare("SELECT * FROM user_progress")
        .all() as Array<Record<string, any>>;
      for (const p of progressRows) {
        if (!eligibleUserIds.has(String(p.user_id))) continue;
        await tx
          .insert(userProgress)
          .values({
            id: p.id,
            userId: p.user_id,
            algorithmId: p.algorithm_id,
            completed: Boolean(p.completed),
            quizScore: Number(p.quiz_score || 0),
            stepsExplored: Number(p.steps_explored || 0),
            lastAccessedAt: p.last_accessed_at ? new Date(p.last_accessed_at) : new Date(),
          })
          .onConflictDoNothing();
      }

      const snippetRows = sqlite
        .prepare("SELECT * FROM saved_snippets")
        .all() as Array<Record<string, any>>;
      for (const s of snippetRows) {
        if (!eligibleUserIds.has(String(s.user_id))) continue;
        const rawInput = String(s.input_data || "");
        await tx
          .insert(savedSnippets)
          .values({
            id: s.id,
            userId: s.user_id,
            title: s.title,
            code: s.code,
            inputData: rawInput,
            inputDataJson: safeParseJson(rawInput),
            algorithmCategory: s.algorithm_category || "custom",
            createdAt: s.created_at ? new Date(s.created_at) : new Date(),
            updatedAt: s.updated_at ? new Date(s.updated_at) : new Date(),
          })
          .onConflictDoNothing();
      }

      const attemptRows = sqlite
        .prepare("SELECT * FROM user_challenge_attempts")
        .all() as Array<Record<string, any>>;
      for (const a of attemptRows) {
        if (!eligibleUserIds.has(String(a.user_id))) continue;
        await tx
          .insert(userChallengeAttempts)
          .values({
            id: a.id,
            userId: a.user_id,
            algorithmId: a.algorithm_id,
            stepIndex: Number(a.step_index || 0),
            challengeType: a.challenge_type,
            selectedOption: a.selected_option,
            correctOption: a.correct_option,
            isCorrect: Boolean(a.is_correct),
            xpEarned: Number(a.xp_earned || 0),
            createdAt: a.created_at ? new Date(a.created_at) : new Date(),
          })
          .onConflictDoNothing();
      }

      const traceRows = sqlite
        .prepare("SELECT * FROM bookmarked_traces")
        .all() as Array<Record<string, any>>;
      for (const t of traceRows) {
        if (!eligibleUserIds.has(String(t.user_id))) continue;
        await tx
          .insert(bookmarkedTraces)
          .values({
            id: t.id,
            userId: t.user_id,
            algorithmId: t.algorithm_id,
            stepIndex: Number(t.step_index || 0),
            stepSnapshot: parseSnapshotJson(String(t.step_snapshot || "{}")),
            note: t.note || "",
            createdAt: t.created_at ? new Date(t.created_at) : new Date(),
          })
          .onConflictDoNothing();
      }
    });

    console.log("✓ Legacy SQLite -> PostgreSQL seed migration completed safely.");
  } finally {
    sqlite.close();
  }
}

seedFromSqlite()
  .catch((err) => {
    console.error("❌ SQLite seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
