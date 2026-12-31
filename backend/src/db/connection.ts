import pg from "pg";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { sql, lt, or, eq } from "drizzle-orm";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { config } from "../config/env.js";
import {
  dbSchema,
  otpVerifications,
  passwordResets,
  aiUsageDaily,
} from "./schema.js";

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, "../../drizzle");
const DEV_PGLITE_DIR = path.resolve(__dirname, "../../data/pglite-dev");

export type AppDatabase = PgDatabase<any, typeof dbSchema>;
export type DbDriverKind =
  | "postgres-pool"
  | "postgres-test-schema"
  | "pglite-dev"
  | "pglite-test";

let activeDb: AppDatabase | null = null;
let activePool: pg.Pool | null = null;
let activePglite: { close: () => Promise<void> } | null = null;
let activeDriver: DbDriverKind | null = null;
let initPromise: Promise<AppDatabase> | null = null;

function withVerifiedTls(connectionUrl: string, requireTls: boolean): string {
  let url: URL;
  try {
    url = new URL(connectionUrl);
  } catch {
    throw new Error("The configured PostgreSQL connection URL is invalid.");
  }
  const sslMode = url.searchParams.get("sslmode") ?? "";
  if (
    requireTls ||
    ["require", "verify-ca", "verify-full"].includes(sslMode) ||
    /\.(neon\.tech|supabase\.co|supabase\.com)$/i.test(url.hostname)
  ) {
    url.searchParams.set("sslmode", "verify-full");
    return url.toString();
  }
  return connectionUrl;
}

async function initConnection(): Promise<AppDatabase> {
  const isTest = process.env.NODE_ENV === "test";

  // 1. Automated Tests — Strictly isolated from main DATABASE_URL
  if (isTest) {
    const testUrl = config.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL?.trim();
    if (testUrl) {
      const schemaName = `algolens_test_${process.pid}_${Date.now()}`;
      const pool = new Pool({
        connectionString: withVerifiedTls(testUrl, process.env.DB_SSL === "true"),
        options: "-c search_path=" + schemaName + ",public",
        max: 5,
        idleTimeoutMillis: 15_000,
        connectionTimeoutMillis: 8_000,
      });
      pool.on("error", (err) => {
        console.error("[PostgreSQL Test Pool Error]:", err.message);
      });

      const setupClient = await pool.connect();
      try {
        const { readMigrationFiles } = await import("drizzle-orm/migrator");
        await setupClient.query("BEGIN");
        await setupClient.query(`CREATE SCHEMA "${schemaName}"`);
        // Generated foreign keys in the original migration explicitly target public.
        // Bind them to this disposable test schema without changing shipped migrations.
        for (const migration of readMigrationFiles({ migrationsFolder: MIGRATIONS_DIR })) {
          for (const statement of migration.sql) {
            await setupClient.query(statement.replaceAll('"public".', `"${schemaName}".`));
          }
        }
        await setupClient.query("COMMIT");
      } catch (error) {
        await setupClient.query("ROLLBACK");
        throw error;
      } finally {
        setupClient.release();
      }

      const db = drizzlePg(pool, { schema: dbSchema }) as NodePgDatabase<typeof dbSchema>;

      activePool = pool;
      activeDb = db;
      activeDriver = "postgres-test-schema";
      return db;
    }

    // In-memory PGlite PostgreSQL engine for isolated tests (works offline & in Docker build test gate)
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
    const { migrate: migratePglite } = await import("drizzle-orm/pglite/migrator");

    const client = new PGlite();
    const db = drizzlePglite(client, { schema: dbSchema });
    await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR });

    activePglite = client;
    activeDb = db as unknown as AppDatabase;
    activeDriver = "pglite-test";
    return activeDb;
  }

  // 2. Configured PostgreSQL URL (Docker Compose Postgres, Neon, Supabase, RDS, Cloud SQL)
  const dbUrl = config.DATABASE_URL || process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    const connectionString = withVerifiedTls(dbUrl, config.DB_SSL);
    const pool = new Pool({
      connectionString,
      max: config.DB_POOL_MAX,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    });
    pool.on("error", (err) => {
      console.error("[PostgreSQL Pool Idle Error]:", err.message);
    });

    const db = drizzlePg(pool, { schema: dbSchema }) as NodePgDatabase<typeof dbSchema>;
    try {
      // Use a separate transaction to hold the lock while Drizzle manages its own.
      // A transaction-scoped lock also works through transaction-mode poolers.
      const lockClient = new pg.Client({ connectionString, connectionTimeoutMillis: 8_000 });
      try {
        await lockClient.connect();
        await lockClient.query("BEGIN");
        await lockClient.query("SET LOCAL lock_timeout = '30s'");
        await lockClient.query("SELECT pg_advisory_xact_lock(736466192, 1)");
        await migratePg(db, { migrationsFolder: MIGRATIONS_DIR });
        await lockClient.query("COMMIT");
      } finally {
        await lockClient.end();
      }
    } catch (error) {
      await pool.end();
      throw error;
    }

    activePool = pool;
    activeDb = db;
    activeDriver = "postgres-pool";
    return db;
  }

  // 3. Production fail-closed guard
  if (config.isProduction) {
    throw new Error(
      "FATAL CONFIG ERROR: DATABASE_URL is required in production mode to connect to PostgreSQL."
    );
  }

  // 4. Local development fallback when Docker/Postgres is not yet started
  fs.mkdirSync(DEV_PGLITE_DIR, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const { migrate: migratePglite } = await import("drizzle-orm/pglite/migrator");

  const client = new PGlite(DEV_PGLITE_DIR);
  const db = drizzlePglite(client, { schema: dbSchema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_DIR });

  activePglite = client;
  activeDb = db as unknown as AppDatabase;
  activeDriver = "pglite-dev";
  console.warn(
    `[AlgoScope DB Warning] DATABASE_URL not configured — running local PostgreSQL via PGlite (${DEV_PGLITE_DIR}). ` +
      `Set DATABASE_URL (e.g. via Docker Compose or Neon/Supabase) for pooled PostgreSQL.`
  );
  return activeDb;
}

export async function ensureDatabaseReady(): Promise<AppDatabase> {
  if (activeDb) return activeDb;
  if (!initPromise) {
    initPromise = initConnection().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function getDb(): Promise<AppDatabase> {
  return ensureDatabaseReady();
}

export function getDbDriverInfo(): { driver: DbDriverKind | "uninitialized"; isolated: boolean } {
  return {
    driver: activeDriver ?? "uninitialized",
    isolated: activeDriver === "pglite-test" || activeDriver === "postgres-test-schema",
  };
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; driver: string }> {
  try {
    const db = await ensureDatabaseReady();
    await db.execute(sql`SELECT 1`);
    return { ok: true, driver: activeDriver || "unknown" };
  } catch {
    return { ok: false, driver: activeDriver || "uninitialized" };
  }
}

export async function cleanupExpiredAuthRecords(): Promise<void> {
  try {
    const db = await ensureDatabaseReady();
    const now = new Date();
    const weekAgoDay = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    await db.delete(otpVerifications).where(lt(otpVerifications.expiresAt, now));
    await db
      .delete(passwordResets)
      .where(or(lt(passwordResets.expiresAt, now), eq(passwordResets.used, true)));
    await db.delete(aiUsageDaily).where(lt(aiUsageDaily.day, weekAgoDay));
  } catch (err) {
    console.warn("[PostgreSQL Cleanup Warning]:", err);
  }
}

export async function closeDatabase(): Promise<void> {
  initPromise = null;
  activeDb = null;
  activeDriver = null;

  if (activePool) {
    const pool = activePool;
    activePool = null;
    await pool.end().catch(() => {});
  }
  if (activePglite) {
    const pglite = activePglite;
    activePglite = null;
    await pglite.close().catch(() => {});
  }
}
