import { randomUUID, createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db/connection.js";
import { executions } from "../db/schema.js";
import type { RunRequest, TraceRequest } from "../types/execution.js";

export type Mode = "run" | "trace";
export type Payload = RunRequest & TraceRequest;
export type Outcome = { status: "COMPLETED" | "FAILED" | "TIMED_OUT"; result?: unknown; error?: string };

export function setting(name: string, fallback: number, max: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) throw new Error("Invalid " + name);
  return value;
}
const capacity = setting("QUEUE_CAPACITY", 50, 10000);
const quota = setting("QUEUE_USER_LIMIT", 4, 50);
const maxAttempts = setting("QUEUE_ATTEMPTS", 3, 8);
const lifetime = setting("QUEUE_DEADLINE_SECONDS", 90, 600);
const retention = setting("QUEUE_RETENTION_HOURS", 24, 720);
const active = sql`status IN ('QUEUED','RUNNING')`;
export const publicFields = sql`id, language, mode, status, attempts, submitted, started, finished, error,
  round(extract(epoch FROM (finished - started))*1000)::integer AS "durationMs"`;

export async function submit(userId: string, key: string, requestId: string, mode: Mode, payload: Payload): Promise<{ id: string; error?: never } | { error: number }> {
  const db = await getDb();
  const fingerprint = createHash("sha256").update(JSON.stringify([mode, payload])).digest("hex");
  return db.transaction(async (tx) => {
    // Serialize admission across replicas, including concurrent retries of the same submission.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(736466192, 2)`);
    const [existing] = await tx.select({ id: executions.id, fingerprint: executions.fingerprint })
      .from(executions).where(and(eq(executions.userId, userId), eq(executions.key, key)));
    if (existing) return existing.fingerprint === fingerprint ? { id: existing.id } : { error: 409 };
    const counts = await tx.execute(sql`SELECT count(*) AS total,
      count(*) FILTER (WHERE user_id=${userId}) AS personal FROM executions WHERE ${active}`);
    if (Number(counts.rows[0].personal) >= quota) return { error: 429 };
    if (Number(counts.rows[0].total) >= capacity) return { error: 503 };
    const [row] = await tx.insert(executions).values({
      userId, requestId, key, fingerprint, mode, language: payload.language, payload,
      deadline: sql`now() + ${lifetime} * interval '1 second'`,
    }).returning({ id: executions.id });
    return row;
  });
}

export async function cancel(user: string, id: string) {
  return (await getDb()).execute(sql`UPDATE executions SET status='CANCELLED', finished=now(),
    payload=NULL, lease=NULL, lease_until=NULL WHERE id=${id} AND user_id=${user} AND ${active}`);
}

export async function recover() {
  const db = await getDb();
  await db.execute(sql`UPDATE executions SET status='TIMED_OUT', finished=now(), payload=NULL,
    error='DEADLINE', lease=NULL, lease_until=NULL WHERE ${active} AND deadline<=now()`);
  await db.execute(sql`UPDATE executions SET lease=NULL, lease_until=NULL,
    status=CASE WHEN attempts>=${maxAttempts} THEN 'FAILED' ELSE 'QUEUED' END,
    finished=CASE WHEN attempts>=${maxAttempts} THEN now() END,
    error=CASE WHEN attempts>=${maxAttempts} THEN 'INFRASTRUCTURE' END,
    payload=CASE WHEN attempts<${maxAttempts} THEN payload END
    WHERE status='RUNNING' AND lease_until<=now()`);
  await db.execute(sql`DELETE FROM executions WHERE id IN
    (SELECT id FROM executions WHERE finished < now()-${retention} * interval '1 hour' LIMIT 200)`);
  const pending = await db.execute(sql`SELECT id,language,mode,attempts,
    row_number() OVER (PARTITION BY user_id ORDER BY submitted,id) AS priority
    FROM executions WHERE status='QUEUED' AND available<=now() AND deadline>now()
    ORDER BY priority,submitted,id`);
  return pending.rows as {id:string; language:string; mode:Mode; attempts:number; priority:string}[];
}

export async function claim(id: string, attempt: number, language: string, mode: Mode) {
  const lease = randomUUID();
  const rows = await (await getDb()).execute(sql`UPDATE executions SET status='RUNNING', lease=${lease},
    lease_until=now()+interval '15 seconds', started=coalesce(started,now()), attempts=attempts+1
    WHERE status='QUEUED' AND id=${id} AND attempts=${attempt} AND language=${language}
    AND mode=${mode} AND available<=now() AND deadline>now()
    RETURNING payload,request_id,extract(epoch FROM (deadline-now()))*1000 AS remaining`);
  if (!rows.rows.length) return;
  const row = rows.rows[0];
  return { id, lease, requestId: row.request_id, payload: row.payload as Payload, remaining: Number(row.remaining), attempt: attempt+1 };
}
export type Claim = NonNullable<Awaited<ReturnType<typeof claim>>>;
function owned(job: Claim) {
  return sql`id=${job.id} AND lease=${job.lease} AND status='RUNNING' AND lease_until>now() AND deadline>now()`;
}
export async function renew(job: Claim) {
  const result = await (await getDb()).execute(sql`UPDATE executions SET lease_until=now()+interval '15 seconds'
    WHERE ${owned(job)} RETURNING id`);
  return result.rows.length === 1;
}
export async function settle(job: Claim, outcome?: Outcome) {
  const db = await getDb();
  if (!outcome && job.attempt < maxAttempts) {
    const delay = Math.round(500 * 2 ** (job.attempt-1) * (1 + Math.random()));
    return db.execute(sql`UPDATE executions SET status='QUEUED', lease=NULL, lease_until=NULL,
      available=now()+${delay} * interval '1 millisecond' WHERE ${owned(job)} RETURNING id`);
  }
  // Exhausted infrastructure failures form a durable, queryable dead-letter set.
  const result = JSON.stringify(outcome?.result ?? null, (_, value) =>
    typeof value === "string" ? value.replace(/[\0\uD800-\uDFFF]/gu, "\uFFFD") : value);
  return db.execute(sql`UPDATE executions SET status=${outcome?.status ?? "FAILED"}, payload=NULL,
    result=${result}::jsonb, error=${outcome ? outcome.error ?? null : "INFRASTRUCTURE"},
    finished=now(), lease=NULL, lease_until=NULL WHERE ${owned(job)} RETURNING id`);
}
