import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { claim, recover, renew, settle, setting, type Mode, type Outcome, type Payload } from "./store.js";
import { resolveLanguage } from "../services/execution/languageRegistry.js";

export const enabled = Boolean(process.env.REDIS_URL && process.env.QUEUE_LANES);
export const lanes = enabled ? [...new Set(process.env.QUEUE_LANES!.split(",").map(s => s.trim()))] : [];
for (const lane of lanes) {
  if (!/^(java-trace|(java|javascript|python|cpp)-run)$/.test(lane)) throw new Error("Invalid QUEUE_LANES");
}
const prefix = process.env.QUEUE_PREFIX || "algoscope";
if (!/^[a-zA-Z0-9_-]+$/.test(prefix)) throw new Error("Invalid QUEUE_PREFIX");
const queues = new Map<string, Queue>();
const workers: Worker[] = [];
let redis: Redis | undefined;
export function connection() {
  if (!enabled) throw new Error("Queue disabled");
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1, connectTimeout: 2500, commandTimeout: 4000 });
    redis.on("error", () => console.warn('{"event":"redis_unavailable"}'));
  }
  return redis;
}
export function queue(lane: string) {
  if (!lanes.includes(lane)) throw new Error("Unknown queue");
  let q = queues.get(lane);
  if (!q) {
    q = new Queue(lane, { prefix, connection: connection() });
    q.on("error", () => console.warn('{"event":"queue_error"}'));
    queues.set(lane, q);
  }
  return q;
}
export async function online(lane: string) {
  if (!lanes.includes(lane)) return false;
  const client = connection();
  if (client.status !== "ready") return false;
  return await client.zcount(prefix + ":live:" + lane, Date.now(), "+inf") > 0;
}
let timer: NodeJS.Timeout | undefined;
let dispatch: Promise<void> | undefined;
export async function reconcile() {
  const pending = await recover();
  for (const lane of lanes) {
    const jobs = pending.filter(row => row.language + "-" + row.mode === lane);
    if (!jobs.length) continue;
    await queue(lane).addBulk(jobs.map(row => ({
      name: row.mode, data: { id: row.id, attempt: row.attempts },
      opts: { jobId: row.id + "-" + row.attempts, priority: Number(row.priority), removeOnComplete: true, removeOnFail: true },
    })));
  }
}
export function kick() {
  if (!enabled || dispatch) return;
  dispatch = reconcile().catch(() => console.warn('{"event":"reconciliation_failed"}'))
    .finally(() => { dispatch = undefined; });
}
export function startScheduler() {
  if (!enabled || timer) return;
  connection();
  kick();
  timer = setInterval(kick, 1500);
  timer.unref();
}
export type Adapter = (mode: Mode, payload: Payload, signal: AbortSignal) => Promise<Outcome>;
const stop = new AbortController();
const registrations: Array<{key:string; id:string; timer:NodeJS.Timeout}> = [];
export function startConsumer(lane: string, execute: Adapter) {
  const [language, operation] = lane.split("-");
  if (!lanes.includes(lane) || resolveLanguage(language)?.language !== language) throw new Error("Unknown lane");
  const mode = operation as Mode;
  const client = connection();
  const blocking = client.duplicate({ maxRetriesPerRequest: null, commandTimeout: undefined });
  blocking.on("error", () => console.warn('{"event":"worker_redis_error"}'));
  const worker = new Worker(lane, async ({ data }) => {
    const job = await claim(data.id, data.attempt, language, mode);
    if (!job) return;
    const controller = new AbortController();
    const deadline = AbortSignal.timeout(Math.max(1, Math.floor(job.remaining)));
    const signal = AbortSignal.any([controller.signal, deadline, stop.signal]);
    let checking = false;
    const heartbeat = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        if (!await renew(job)) controller.abort();
      } catch { controller.abort(); }
      finally { checking = false; }
    }, 1000);
    let outcome: Outcome | undefined;
    try {
      outcome = await execute(mode, job.payload, signal);
    } catch {
      if (!signal.aborted) console.warn(JSON.stringify({ event: "adapter_error", lane, id: job.id, requestId: job.requestId }));
    } finally { clearInterval(heartbeat); }
    if (controller.signal.aborted || deadline.aborted) return;
    const saved = await settle(job, outcome);
    if (saved.rows.length) console.log(JSON.stringify({ event: "execution_attempt", lane, id: job.id,
      requestId: job.requestId, attempt: job.attempt, outcome: outcome?.status ?? "infrastructure" }));
  }, { prefix, connection: blocking, concurrency: setting("QUEUE_CONCURRENCY", 2, 16), stalledInterval: 10000 });
  worker.on("error", () => console.warn('{"event":"worker_error"}'));
  worker.on("closed", () => blocking.disconnect());
  workers.push(worker);
  const key = prefix + ":live:" + lane;
  const id = worker.id;
  const register = async () => {
    if (stop.signal.aborted || client.status !== "ready" || !worker.isRunning()) return;
    try {
      await client.zremrangebyscore(key, "-inf", Date.now());
      await client.zadd(key, Date.now() + 15000, id);
    } catch { console.warn('{"event":"heartbeat_failed"}'); }
  };
  worker.on("ready", register);
  registrations.push({ key, id, timer: setInterval(register, 4000) });
  return worker;
}
export async function workerCount(lane: string) {
  return connection().zcount(prefix + ":live:" + lane, Date.now(), "+inf");
}
export async function shutdown() {
  clearInterval(timer);
  stop.abort();
  for (const registration of registrations) {
    clearInterval(registration.timer);
    if (redis?.status === "ready") await redis.zrem(registration.key, registration.id).catch(() => undefined);
  }
  await dispatch;
  await Promise.all(workers.map(worker => worker.close()));
  await Promise.all([...queues.values()].map(q => q.close()));
  redis?.disconnect();
}
