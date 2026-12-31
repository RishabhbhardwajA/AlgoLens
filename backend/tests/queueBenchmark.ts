import "./setupEnv.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { cpus, totalmem } from "node:os";
import { sql } from "drizzle-orm";

const users = Number(process.argv[2] || 10);
assert.ok([10, 50, 100, 500, 1000].includes(users));
assert.ok(process.env.TEST_REDIS_URL?.startsWith("redis://127.0.0.1:"));
Object.assign(process.env, {
  QUEUE_PREFIX: "bench-" + randomUUID(), REDIS_URL: process.env.TEST_REDIS_URL,
  QUEUE_LANES: "java-trace", TEST_DATABASE_URL: "", ENABLE_JAVA_TRACING: "true",
  QUEUE_CAPACITY: "1000", QUEUE_DEADLINE_SECONDS: process.env.BENCH_DEADLINE || "600", QUEUE_CONCURRENCY: "2",
});
const { default: worker } = await import("../src/tracer/java/worker/server.js");
const server = worker.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address === "object");
const { config } = await import("../src/config/env.js");
config.JAVA_TRACE_WORKER_URL = "http://127.0.0.1:" + address.port;
const { getDb, closeDatabase } = await import("../src/db/connection.js");
const { startConsumer, startScheduler, shutdown, online, kick } = await import("../src/jobs/queue.js");
const { adapterFor } = await import("../src/jobs/adapter.js");
const { submit } = await import("../src/jobs/store.js");
const db = await getDb();
const run = adapterFor("java-trace");
const sourceCode = "public class Main { public static void main(String[] args) { int sum=0; for(int i=1;i<=8;i++){ sum+=i; } System.out.println(sum); } }";
const input = { language: "java", sourceCode };
const ids = Array.from({length: users}, () => randomUUID());
for (const id of ids) await db.execute(sql`INSERT INTO users (id,name,email) VALUES (${id},'Benchmark',${id+"@example.test"})`);
console.log(JSON.stringify({users, cpu: cpus()[0].model, logical: cpus().length, ram: totalmem()}));
try {
  let busy = 0;
  startConsumer("java-trace", async (...args) => {
    const began = performance.now();
    try { return await run(...args); }
    finally { busy += performance.now() - began; }
  });
  startScheduler();
  for (let i=0; i<80 && !await online("java-trace"); i++) await delay(100);
  assert.ok(await online("java-trace"));
  const start = performance.now();
  const cpu = process.cpuUsage();
  let peakRss = 0;
  const times: number[] = [];
  const pending = new Set<string>();
  await Promise.all(ids.map(async id => {
    const accepted = await submit(id, randomUUID(), randomUUID(), "trace", input);
    assert.ok(accepted.id);
    pending.add(accepted.id);
  }));
  const acceptedMs = performance.now()-start;
  kick();
  let failed = 0;
  let timedOut = 0;
  let wait = 0;
  while (pending.size) {
    assert.ok(performance.now()-start < 620000);
    await delay(250);
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    const done = await db.execute(sql`SELECT id,status,result->>'stdout' AS output,
      extract(epoch from (finished-submitted))*1000 AS latency,
      extract(epoch from (coalesce(started,finished)-submitted))*1000 AS wait FROM executions WHERE finished IS NOT NULL`);
    for (const row of done.rows) {
      if (!pending.delete(String(row.id))) continue;
      if (row.status !== "COMPLETED" || String(row.output).trim() !== "36") failed++;
      if (row.status === "TIMED_OUT") timedOut++;
      times.push(Number(row.latency));
      wait += Number(row.wait);
    }
  }
  const elapsed = performance.now()-start;
  const usage = process.cpuUsage(cpu);
  times.sort((a,b) => a-b);
  const percentile = (p:number) => times[Math.ceil(p*users)-1];
  console.log(JSON.stringify({ users, failed, timedOut, elapsed, acceptedMs, admissionPerSec: users*1000/acceptedMs,
    completedPerSec: (users-failed)*1000/elapsed, mean: times.reduce((a,b)=>a+b,0)/users,
    p50:percentile(.5), p95:percentile(.95), p99:percentile(.99), meanWait:wait/users,
    slotUsage:busy/(elapsed*2), nodeCpuMs:(usage.user+usage.system)/1000, peakRss }));
  assert.equal(failed, 0);
} finally {
  await shutdown();
  server.close();
  await closeDatabase();
}
