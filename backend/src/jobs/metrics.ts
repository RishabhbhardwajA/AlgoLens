import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { sql } from "drizzle-orm";
import { getDb } from "../db/connection.js";
import { connection, enabled, lanes, workerCount } from "./queue.js";

const totals = new Map<number, { count: number; seconds: number }>();
export function recordRequest(code: number, seconds: number) {
  const group = Math.floor(code / 100);
  const current = totals.get(group) ?? { count: 0, seconds: 0 };
  current.count++;
  current.seconds += seconds;
  totals.set(group, current);
}
export const metrics: RequestHandler = async (req, res) => {
  const token = process.env.METRICS_TOKEN;
  const auth = Buffer.from(req.get("Authorization") ?? "");
  const expected = Buffer.from("Bearer " + token);
  if (!token || token.length < 32 || auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    res.sendStatus(404);
    return;
  }
  const usage = process.cpuUsage();
  const lines = [
    "algoscope_process_cpu_seconds_total " + (usage.user + usage.system) / 1e6,
    "algoscope_process_rss_bytes " + process.memoryUsage().rss,
  ];
  for (const [group, values] of totals) {
    lines.push(`algoscope_requests_total{status="${group}xx"} ${values.count}`,
      `algoscope_request_seconds_total{status="${group}xx"} ${values.seconds}`);
  }
  if (enabled) {
    try {
      await connection().ping();
      for (const lane of lanes) {
        lines.push(`algoscope_workers{lane="${lane}"} ${await workerCount(lane)}`);
      }
      lines.push("algoscope_redis_up 1");
    } catch { lines.push("algoscope_redis_up 0"); }
  }
  try {
    const result = await (await getDb()).execute(sql`SELECT language || '-' || mode AS lane, status,
      count(*) AS jobs, sum(greatest(attempts-1,0)) AS retries,
      coalesce(avg(extract(epoch FROM (coalesce(started,now())-submitted))),0) AS wait,
      coalesce(avg(extract(epoch FROM (finished-started))),0) AS duration,
      count(*) FILTER (WHERE finished > now()-interval '1 minute') AS recent
      FROM executions GROUP BY language,mode,status`);
    for (const row of result.rows) {
      const labels = `lane="${row.lane}",status="${row.status}"`;
      for (const field of ["jobs", "retries", "wait", "duration", "recent"])
        lines.push(`algoscope_${field}{${labels}} ${row[field]}`);
    }
    lines.push("algoscope_database_up 1");
  } catch { lines.push("algoscope_database_up 0"); }
  res.set("Cache-Control", "no-store").type("text/plain").send(lines.join("\n") + "\n");
};
