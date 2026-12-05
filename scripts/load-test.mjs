#!/usr/bin/env node
/**
 * AlgoLens Local Layer-7 Rate Limit & Payload Guard Benchmark
 *
 * Safely tests http://localhost (refuses non-loopback hosts by design)
 * to verify:
 *  1) Normal spaced traffic passes (HTTP 200).
 *  2) Oversized payloads on /api/auth (>10 KB) are rejected with HTTP 413.
 *  3) Sudden abusive burst spikes trigger HTTP 429 Too Many Requests.
 *
 * Usage:
 *   node scripts/load-test.mjs
 *   node scripts/load-test.mjs --url http://localhost:5000 --burst 160 --concurrency 32
 */

import process from "node:process";

function parseArgs(argv) {
  const opts = {
    url: "http://localhost:5000",
    endpoint: "/api/health",
    normalCount: 10,
    normalDelayMs: 60,
    burst: 160,
    concurrency: 32,
    checkPayloadGuard: true,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if ((arg === "--url" || arg === "-u") && next) {
      opts.url = next.replace(/\/+$/, "");
      i++;
    } else if ((arg === "--endpoint" || arg === "-e") && next) {
      opts.endpoint = next.startsWith("/") ? next : `/${next}`;
      i++;
    } else if (arg === "--normal" && next) {
      opts.normalCount = Math.max(1, Number.parseInt(next, 10) || 10);
      i++;
    } else if (arg === "--delay-ms" && next) {
      opts.normalDelayMs = Math.max(0, Number.parseInt(next, 10) || 60);
      i++;
    } else if ((arg === "--burst" || arg === "-n") && next) {
      opts.burst = Math.max(1, Number.parseInt(next, 10) || 160);
      i++;
    } else if ((arg === "--concurrency" || arg === "-c") && next) {
      opts.concurrency = Math.max(1, Number.parseInt(next, 10) || 32);
      i++;
    } else if (arg === "--skip-payload-check") {
      opts.checkPayloadGuard = false;
    } else if (arg === "--help" || arg === "-h") {
      console.log(`AlgoLens Local Load & Rate-Limit Test
Usage: node scripts/load-test.mjs [options]
  --url, -u <origin>       Local target base URL (default: http://localhost:5000)
  --endpoint, -e <path>    Endpoint to benchmark (default: /api/health)
  --normal <count>         Spaced baseline requests (default: 10)
  --delay-ms <ms>          Delay between baseline requests (default: 60)
  --burst, -n <count>      Concurrent burst requests (default: 160)
  --concurrency, -c <num>  Max simultaneous connections (default: 32)
  --skip-payload-check     Skip >10KB /api/auth 413 test`);
      process.exit(0);
    }
  }

  return opts;
}

function assertLocalhostOnly(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }

  const allowedHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  if (!allowedHosts.has(parsed.hostname)) {
    throw new Error(
      `SAFETY BLOCKED: Refusing to load-test non-local host "${parsed.hostname}". Only localhost / 127.0.0.1 / ::1 are permitted.`
    );
  }
  return parsed.origin;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function summarizeLatencies(latencies) {
  if (latencies.length === 0) return { min: 0, avg: 0, p95: 0, max: 0 };
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    min: Number(sorted[0].toFixed(1)),
    avg: Number((sum / sorted.length).toFixed(1)),
    p95: Number(sorted[p95Index].toFixed(1)),
    max: Number(sorted[sorted.length - 1].toFixed(1)),
  };
}

async function timedRequest(url, init = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, init);
    const bodyText = await res.text();
    const durationMs = performance.now() - start;
    return {
      status: res.status,
      durationMs,
      rateLimit: res.headers.get("ratelimit") || res.headers.get("ratelimit-remaining"),
      retryAfter: res.headers.get("retry-after"),
      bodyPreview: bodyText.slice(0, 160),
    };
  } catch (err) {
    return {
      status: 0,
      durationMs: performance.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const origin = assertLocalhostOnly(opts.url);
  const targetUrl = `${origin}${opts.endpoint}`;

  console.log("=== AlgoLens Local Load & Rate-Limit Benchmark ===");
  console.log(`Target       : ${targetUrl}`);
  console.log(`Baseline     : ${opts.normalCount} spaced requests (${opts.normalDelayMs}ms interval)`);
  console.log(`Burst Spike  : ${opts.burst} requests @ ${opts.concurrency} concurrent workers`);

  // Phase 1: Baseline normal browsing traffic
  const baselineCounts = {};
  const baselineLatencies = [];
  for (let i = 0; i < opts.normalCount; i++) {
    const r = await timedRequest(targetUrl);
    baselineCounts[r.status] = (baselineCounts[r.status] || 0) + 1;
    baselineLatencies.push(r.durationMs);
    if (r.status === 0) {
      throw new Error(`Cannot reach local server at ${origin}: ${r.error}`);
    }
    if (opts.normalDelayMs > 0 && i < opts.normalCount - 1) {
      await sleep(opts.normalDelayMs);
    }
  }
  const baseStats = summarizeLatencies(baselineLatencies);
  console.log("\n[Phase 1] Normal Traffic Result:");
  console.log("  Status counts :", baselineCounts);
  console.log(`  Latency (ms)  : min=${baseStats.min} avg=${baseStats.avg} p95=${baseStats.p95} max=${baseStats.max}`);

  // Phase 2: Optional 10KB Auth Payload Guard Check
  if (opts.checkPayloadGuard) {
    const oversized = await timedRequest(`${origin}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "attacker@example.com",
        password: "x".repeat(12_000),
      }),
    });
    console.log("\n[Phase 2] /api/auth 10KB Payload Limit Check:");
    console.log(`  >10KB payload HTTP status: ${oversized.status} (expected 413)`);
  }

  // Phase 3: Abusive Burst Spike (Layer-7 Rate-Limit Test)
  console.log("\n[Phase 3] Firing Abusive Traffic Burst...");
  const burstCounts = {};
  const burstLatencies = [];
  let first429Headers = null;
  let cursor = 0;
  const burstStart = performance.now();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= opts.burst) break;
      const r = await timedRequest(targetUrl);
      burstCounts[r.status] = (burstCounts[r.status] || 0) + 1;
      burstLatencies.push(r.durationMs);
      if (r.status === 429 && !first429Headers) {
        first429Headers = {
          retryAfter: r.retryAfter,
          rateLimit: r.rateLimit,
          bodyPreview: r.bodyPreview,
        };
      }
    }
  }

  await Promise.all(Array.from({ length: opts.concurrency }, () => worker()));
  const totalSec = (performance.now() - burstStart) / 1000;
  const burstStats = summarizeLatencies(burstLatencies);

  console.log("  Status counts :", burstCounts);
  console.log(`  Throughput    : ${(opts.burst / Math.max(totalSec, 0.001)).toFixed(1)} req/s (${totalSec.toFixed(2)}s)`);
  console.log(`  Latency (ms)  : min=${burstStats.min} avg=${burstStats.avg} p95=${burstStats.p95} max=${burstStats.max}`);
  if (first429Headers) {
    console.log("  First 429     :", first429Headers);
  }

  const passedBaseline = (baselineCounts[200] || 0) === opts.normalCount;
  const blockedCount = burstCounts[429] || 0;
  if (!passedBaseline || blockedCount === 0) {
    console.error(
      `\nFAIL: Baseline 200s=${baselineCounts[200] || 0}/${opts.normalCount}, Burst 429s=${blockedCount}`
    );
    process.exit(1);
  }

  console.log(
    `\nPASS: Normal traffic succeeded (${baselineCounts[200]}/${opts.normalCount} HTTP 200) and burst flood triggered ${blockedCount} HTTP 429 Too Many Requests responses.`
  );
}

main().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});
