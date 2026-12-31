import "./setupEnv.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { sql } from "drizzle-orm";
import { test } from "node:test";

const url = process.env.TEST_REDIS_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Set a local TEST_REDIS_URL");
Object.assign(process.env, {
  REDIS_URL: url, QUEUE_PREFIX: "test-" + randomUUID(), QUEUE_LANES: "java-trace",
  QUEUE_ATTEMPTS: "2", QUEUE_USER_LIMIT: "3", QUEUE_CONCURRENCY: "2",
  TEST_DATABASE_URL: process.env.QUEUE_TEST_DATABASE_URL || "", ENABLE_JAVA_TRACING: "true", JAVA_TRACE_WORKER_URL: "http://127.0.0.1:5050",
  METRICS_TOKEN: randomUUID(),
});
const { default: app } = await import("../src/app.js");
const { default: tracer } = await import("../src/tracer/java/worker/server.js");
const { adapterFor } = await import("../src/jobs/adapter.js");
const { config } = await import("../src/config/env.js");
const { getDb, closeDatabase } = await import("../src/db/connection.js");
const { authService } = await import("../src/services/authService.js");
const { startConsumer, startScheduler, shutdown, online, queue } = await import("../src/jobs/queue.js");
const { claim, cancel, submit, settle, recover } = await import("../src/jobs/store.js");

test("Redis delivery, HTTP ownership, JDI, cancellation, retries and stale leases", { timeout: 120000 }, async () => {
  const db = await getDb();
  const api = app.listen(0, "127.0.0.1");
  const worker = tracer.listen(0, "127.0.0.1");
  await Promise.all([once(api, "listening"), once(worker, "listening")]);
  function origin(server: typeof api) {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    return "http://127.0.0.1:" + address.port;
  }
  config.JAVA_TRACE_WORKER_URL = origin(worker);
  const remote = adapterFor("java-trace");
  const endpoint = origin(api) + "/api/execution/jobs";
  const create = (name: string) => authService.findOrLinkGoogleAccount({
    name, email: name + "@example.test", googleId: randomUUID(),
  });
  const alice = await create("alice");
  const bob = await create("bob");
  const headers = (token: string) => ({ Cookie: "algolens_session=" + token, "Content-Type": "application/json" });
  const input = { language: "java", sourceCode: "public class Main { public static void main(String[] args) { int x=42; System.out.println(x); } }" };
  async function post(sourceCode: string, key = randomUUID()) {
    return fetch(endpoint + "/trace", { method: "POST", headers: { ...headers(alice.token), "Idempotency-Key": key },
      body: JSON.stringify({ ...input, sourceCode }) });
  }
  async function waitFor(id: string, state: string) {
    for (let i = 0; i < 200; i++) {
      const response = await fetch(endpoint + "/" + id, { headers: headers(alice.token) });
      assert.equal(response.status, 200);
      const row = await response.json();
      if (row.status === state) return row;
      if (row.finished) assert.fail("Unexpected " + row.status + " " + row.error);
      await delay(300);
    }
    throw new Error("Job failed to reach " + state);
  }
  let attempts = 0;
  let aborted = false;
  try {
    const submission = await submit(alice.user.id, randomUUID(), randomUUID(), "trace", input);
    assert.ok("id" in submission);
    const stale = (await claim(submission.id, 0, "java", "trace"))!;
    await db.execute(sql`UPDATE executions SET lease_until=now()-interval '1 second' WHERE id=${submission.id}`);
    await recover();
    const next = (await claim(submission.id, 1, "java", "trace"))!;
    assert.equal((await settle(stale, { status: "COMPLETED" })).rows.length, 0);
    await cancel(alice.user.id, next.id);
    assert.equal((await settle(next, { status: "COMPLETED" })).rows.length, 0);
    assert.equal((await fetch(endpoint)).status, 401);
    assert.equal((await fetch(origin(api) + "/metrics")).status, 404);
    startScheduler();
    startConsumer("java-trace", async (_, payload, signal) => {
      if (payload.sourceCode === "cancel") {
        await once(signal, "abort");
        aborted = true;
        throw new Error("cancelled");
      }
      if (payload.sourceCode === "unavailable") throw new Error("offline");
      if (attempts++ === 0) throw new Error("transient test outage");
      return remote("trace", payload, signal);
    });
    for (let i = 0; i < 60 && !await online("java-trace"); i++) await delay(100);
    assert.ok(await online("java-trace"));
    const key = randomUUID();
    const response = await post(input.sourceCode, key);
    assert.equal(response.status, 202);
    const { id } = await response.json();
    assert.equal((await (await post(input.sourceCode, key)).json()).id, id);
    assert.equal((await post("changed", key)).status, 409);
    assert.equal((await fetch(endpoint + "/" + id, { method: "DELETE", headers: headers(bob.token) })).status, 404);
    const slow = await (await post("cancel")).json();
    await waitFor(slow.id, "RUNNING");
    const cancelled = await fetch(endpoint + "/" + slow.id, { method: "DELETE", headers: headers(alice.token) });
    assert.equal((await cancelled.json()).status, "CANCELLED");
    const done = await waitFor(id, "COMPLETED");
    assert.equal(done.attempts, 2);
    assert.ok(done.result.events.length > 0);
    assert.match(done.result.stdout, /42/);
    assert.equal(aborted, true);
    const large = await (await post("public class Main { public static void main(String[] args) {\n" +
      "int sum=0;\nfor(int i=0;i<120;i++){\nsum+=i;\n}\nSystem.out.println(sum);\n} }")).json();
    const trace = await waitFor(large.id, "COMPLETED");
    assert.ok(Buffer.byteLength(JSON.stringify(trace.result)) > 65536);
    assert.equal(trace.result.stdout.trim(), "7140");
    const bad = await (await post("public class Main { nope }")).json();
    const failed = await waitFor(bad.id, "FAILED");
    assert.equal(failed.attempts, 1);
    assert.ok(failed.result.compilationOutput);
    const outage = await (await post("unavailable")).json();
    assert.equal((await waitFor(outage.id, "FAILED")).error, "INFRASTRUCTURE");
    const history = await (await fetch(endpoint + "?limit=2", {headers: headers(alice.token)})).json();
    assert.equal(history.length, 2);
    assert.ok(!("payload" in history[0]));
    const scrape = await fetch(origin(api) + "/metrics", { headers: { Authorization: "Bearer " + process.env.METRICS_TOKEN } });
    assert.equal(scrape.status, 200);
    const metrics = await scrape.text();
    assert.match(metrics, /algoscope_database_up 1/);
    assert.match(metrics, /algoscope_workers\{lane="java-trace"\} 1/);
    assert.ok(!metrics.includes(id) && !metrics.includes(input.sourceCode));
    if (process.env.QUEUE_BROWSER === "1") {
      const { chromium } = await import("playwright-core");
      const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
      try {
        const page = await browser.newPage();
        await page.context().addCookies([{ name: "algolens_session", value: bob.token, url: origin(api), httpOnly: true }]);
        await page.route("**/*", route => route.request().url().startsWith(origin(api) + "/") ? route.continue() : route.abort());
        await page.goto(origin(api) + "/playground");
        await page.getByRole("button", { name: "Java", exact: true }).click();
        await page.locator("textarea").first().fill(input.sourceCode);
        await page.getByRole("button", { name: "Trace & Visualize" }).click();
        await page.getByText(/COMPLETED.*ms/).waitFor();
        await page.getByRole("slider", { name: "Execution step scrubber" }).waitFor();
      } finally { await browser.close(); }
    }
    assert.equal((await db.execute(sql`SELECT id FROM executions WHERE payload IS NOT NULL`)).rows.length, 0);
  } finally {
    api.close();
    worker.close();
    await queue("java-trace").clean(0, 20, "completed");
    await shutdown();
    await closeDatabase();
  }
});
