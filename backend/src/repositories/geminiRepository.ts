import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/connection.js";
import { geminiHistory } from "../db/schema.js";
import type { IGeminiRepository } from "./contracts.js";
import type { GeminiHistoryRecord } from "../types/index.js";

function mapHistoryRow(row: typeof geminiHistory.$inferSelect): GeminiHistoryRecord {
  return {
    id: row.id,
    user_id: row.userId,
    kind: row.kind,
    algorithm_id: row.algorithmId,
    step_line: row.stepLine ?? null,
    prompt_query: row.promptQuery || "",
    request_context: row.requestContext || {},
    response_payload: row.responsePayload,
    source: row.source,
    created_at: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  };
}

export const geminiRepository: IGeminiRepository = {
  /**
   * Atomically reserves 1 unit of daily AI quota for both global and user scopes inside a transaction.
   * Rejects cleanly (returns false and rolls back) if either cap is reached.
   */
  async reserveDailyQuota(
    userId: string | undefined,
    globalCap: number,
    userCap: number
  ): Promise<boolean> {
    if (globalCap <= 0 || (userId && userCap <= 0)) {
      return false;
    }

    const db = await getDb();
    const day = new Date().toISOString().slice(0, 10);
    const now = new Date();
    const userScope = userId ? `user:${userId}` : null;

    try {
      return await db.transaction(async (tx) => {
        const globalRes = await tx.execute(sql`
          INSERT INTO ai_usage_daily (day, scope, count, updated_at)
          VALUES (${day}, 'global', 1, ${now})
          ON CONFLICT (day, scope) DO UPDATE
            SET count = ai_usage_daily.count + 1,
                updated_at = EXCLUDED.updated_at
            WHERE ai_usage_daily.count < ${globalCap}
          RETURNING count
        `);
        if (!globalRes.rows || globalRes.rows.length === 0) {
          return false;
        }

        if (userScope) {
          const userRes = await tx.execute(sql`
            INSERT INTO ai_usage_daily (day, scope, count, updated_at)
            VALUES (${day}, ${userScope}, 1, ${now})
            ON CONFLICT (day, scope) DO UPDATE
              SET count = ai_usage_daily.count + 1,
                  updated_at = EXCLUDED.updated_at
              WHERE ai_usage_daily.count < ${userCap}
            RETURNING count
          `);
          if (!userRes.rows || userRes.rows.length === 0) {
            throw new Error("USER_QUOTA_EXCEEDED");
          }
        }

        return true;
      });
    } catch {
      return false;
    }
  },

  async saveHistory(params): Promise<GeminiHistoryRecord> {
    const db = await getDb();
    const rows = await db
      .insert(geminiHistory)
      .values({
        userId: params.userId,
        kind: params.kind,
        algorithmId: params.algorithmId.trim(),
        stepLine: params.stepLine ?? null,
        promptQuery: params.promptQuery || "",
        requestContext: params.requestContext || {},
        responsePayload: params.responsePayload,
        source: params.source,
        createdAt: new Date(),
      })
      .returning();
    return mapHistoryRow(rows[0]);
  },

  async getHistory(userId, options = {}): Promise<GeminiHistoryRecord[]> {
    const db = await getDb();
    const conditions = [eq(geminiHistory.userId, userId)];
    if (options.algorithmId) {
      conditions.push(eq(geminiHistory.algorithmId, options.algorithmId.trim()));
    }
    if (options.kind) {
      conditions.push(eq(geminiHistory.kind, options.kind));
    }

    const limit = Math.min(Math.max(options.limit ?? 30, 1), 100);
    const rows = await db
      .select()
      .from(geminiHistory)
      .where(and(...conditions))
      .orderBy(desc(geminiHistory.createdAt))
      .limit(limit);

    return rows.map(mapHistoryRow);
  },

  async deleteHistory(userId: string, id: string): Promise<boolean> {
    const db = await getDb();
    const rows = await db
      .delete(geminiHistory)
      .where(and(eq(geminiHistory.id, id), eq(geminiHistory.userId, userId)))
      .returning({ id: geminiHistory.id });
    return rows.length > 0;
  },
};
