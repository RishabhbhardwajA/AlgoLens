# Java queue measurements

One burst per row on Windows, Intel Core i7-12650H, 16 logical CPUs, 16,869,548,032 bytes RAM, Node 22.18, JDK 24, PGlite, Redis 8.0.5 on WSL loopback. One local HTTP JDI worker with two slots and one BullMQ consumer at concurrency two. No container CPU or memory quotas. Each distinct synthetic owner submits a Java loop summing 1 through 8. The harness requires successful completion and stdout 36. It measures concurrent store submissions through real queue delivery, compilation, tracing and persistence. Admission/s excludes HTTP, login and UI costs.

| Burst | BullMQ | Deadline s | Wall s | Admission/s | Correct/s | Failed | Mean s | p50 s | p95 s | p99 s | Mean wait s |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|10|5.81.6|600|11.15|122.87|0.897|0|6.38|5.99|10.90|10.90|4.23|
|50|5.81.6|600|47.37|173.96|1.056|0|23.62|23.38|43.99|46.85|21.76|
|100|5.81.6|600|115.61|139.64|0.865|0|63.13|65.12|110.96|114.50|60.84|
|10|6.9.13|600|9.21|144.92|1.085|0|5.59|5.61|9.12|9.12|3.79|
|10 (repeat)|6.9.13|600|18.34|92.58|0.545|0|11.14|11.27|18.08|18.08|7.56|
|500|6.9.13|90|93.38|181.64|1.114|396|82.07|90.65|91.37|91.48|unavailable|

Latencies cover durable submission to terminal state including failures. Timeout cleanup happens on scheduler ticks. The 500 burst failed its correctness assertion with 396 timeouts (79.2%). Some jobs never started. The original wait calculation treated those as zero and its utilization calculation included retry delays. Both figures are excluded for that burst. The harness now measures adapter occupancy directly and includes time to expiry for never-started jobs. Prior successful runs used first-start to finish as a slot occupancy estimate.

| Burst in table order | Node CPU ms | Peak sampled Node RSS bytes | Estimated slot occupancy |
|---|---:|---:|---:|
|10|1140|470962176|96.6%|
|50|3797|447954944|98.2%|
|100|8500|449499136|98.8%|
|10|875|451661824|97.7%|
|10 (repeat)|1703|451031040|97.2% measured directly|
|500|14688|489066496|unavailable|

CPU and RSS exclude Java and Redis. Hardware contention, differing deadlines and dependency versions preclude a version speedup claim. The 100-job run spent most time waiting. The default application capacity is now 50. The harness deliberately sets capacity to 1000 to test overload. A slower deployment may need a lower limit. No 1000-user run, multi-node scaling result, HTTP RPS or equivalent synchronous baseline was measured. The old synchronous path rejects bursts rather than buffering the same population.

## Reproduce on a disposable development machine

Use Bash, Node 22, JDK with JDI and local Redis. Follow [setup](CONTRIBUTING.md), then run

```bash
export TEST_REDIS_URL=redis://127.0.0.1:6379
for n in 10 50 100; do npm --prefix backend run benchmark:queue -- "$n"; done
BENCH_DEADLINE=90 npm --prefix backend run benchmark:queue -- 500
```

Expect a nonzero exit when any job fails. Only run `npm --prefix backend run benchmark:queue -- 1000` with sufficient isolated capacity. Keep raw output and configuration for every new comparison.
