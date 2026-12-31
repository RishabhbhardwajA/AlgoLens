import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { sql } from "drizzle-orm";

const database = new URL(process.env.QUEUE_TEST_DATABASE_URL!);
const redis = new URL(process.env.TEST_REDIS_URL!);
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/algoscope_crash_test");
assert.equal(redis.hostname, "127.0.0.1");
Object.assign(process.env, {
  NODE_ENV: "production", EXECUTION_ROLE: "dispatcher", DATABASE_URL: database.href,
  REDIS_URL: redis.href, QUEUE_PREFIX: "crash-" + randomUUID(), QUEUE_LANES: "java-trace",
  ENABLE_JAVA_TRACING: "true", QUEUE_ATTEMPTS: "3", QUEUE_DEADLINE_SECONDS: "120",
  RUN_STANDALONE_WORKER: "false", PORT: "0", DB_SSL: "false",
});
const { getDb, closeDatabase } = await import("../src/db/connection.js");
const { submit } = await import("../src/jobs/store.js");
const { startScheduler, shutdown } = await import("../src/jobs/queue.js");
const { default: tracer } = await import("../src/tracer/java/worker/server.js");
const server = tracer.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address === "object");
const launch = () => fork(new URL("../dist/jobs/worker.js", import.meta.url), [], {
  execArgv: [], env: { ...process.env, EXECUTION_ROLE: "dispatcher",
    JAVA_TRACE_WORKER_URL: "http://127.0.0.1:" + address.port },
});
let child: ReturnType<typeof launch> | undefined;
async function terminate() {
  if (child && child.exitCode === null && !child.signalCode) {
    const exited = once(child, "exit");
    child.kill("SIGKILL");
    await exited;
  }
}
try {
  const db = await getDb();
  const user = randomUUID();
  await db.execute(sql`INSERT INTO users (id,name,email) VALUES (${user},'Recovery',${user+"@example.test"})`);
  const { id } = await submit(user, randomUUID(), randomUUID(), "trace", {
    language: "java", sourceCode: "public class Main { public static void main(String[] args) { System.out.println(42); } }",
  });
  assert.ok(id);
  startScheduler();
  child = launch();
  const until = Date.now() + 100000;
  let restarted = false;
  while (Date.now() < until) {
    const { rows: [row] } = await db.execute(sql`SELECT status,attempts,result->>'stdout' AS output
      FROM executions WHERE id=${id}`);
    if (!restarted && row.status === "RUNNING") {
      await terminate();
      restarted = true;
      child = launch();
    } else if (row.status === "COMPLETED") {
      assert.ok(restarted);
      assert.equal(row.attempts, 2);
      assert.equal(String(row.output).trim(), "42");
      console.log("Recovered on attempt 2 with expected stdout");
      break;
    } else assert.ok(["QUEUED", "RUNNING"].includes(String(row.status)), String(row.status));
    await delay(50);
  }
  assert.ok(Date.now() < until, "Recovery timed out");
} finally {
  await terminate();
  await shutdown();
  server.close();
  await closeDatabase();
}
