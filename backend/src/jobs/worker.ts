import { createServer } from "node:http";
import { config } from "../config/env.js";
import { checkDatabaseHealth, closeDatabase, ensureDatabaseReady } from "../db/connection.js";
import { connection, lanes, shutdown, startConsumer } from "./queue.js";
import { adapterFor } from "./adapter.js";

if (config.EXECUTION_ROLE !== "dispatcher" || !config.DATABASE_URL || !lanes.length)
  throw new Error("Dispatcher requires EXECUTION_ROLE=dispatcher, PostgreSQL, Redis and queue lanes");
const adapters = lanes.map(adapterFor);
await ensureDatabaseReady();
const workers = lanes.map((lane, i) => startConsumer(lane, adapters[i]));
let draining = false;
const health = createServer(async (req, res) => {
  if (req.url === "/live") return res.end("ok");
  if (req.url !== "/ready") return res.writeHead(404).end();
  const ready = !draining && workers.every(w => w.isRunning()) && connection().status === "ready" && (await checkDatabaseHealth()).ok;
  res.writeHead(ready ? 200 : 503).end();
}).listen(Number(process.env.PORT || 5051));
async function drain() {
  if (draining) return;
  draining = true;
  health.close();
  setTimeout(() => process.exit(1), 20000).unref();
  await shutdown();
  await closeDatabase();
}
process.on("SIGTERM", drain);
process.on("SIGINT", drain);
