# Distributed execution

## System and trust boundaries

```mermaid
flowchart LR
  UI[React Playground] --> JS[Browser JS worker]
  UI --> API[Express API]
  API --> PG[(PostgreSQL)]
  API --> Q[(Redis / BullMQ)]
  Q --> D[Trusted dispatcher]
  D --> PG
  D --> J[Private Java JDI worker]
  D --> R[Configured Judge0 provider]
  P[Prometheus] --> API
  G[Grafana] --> P
```

The API returns a durable ID so a waiting request need not hold a connection or execution slot. Redis handles prioritized delivery and short-lived registration. PostgreSQL owns job state. Both trusted roles use the existing application image to avoid a second build of the same backend. Keep the untrusted runtime in its own image and network. See [security](../SECURITY.md) before enabling execution.

## HTTP contract

All paths below start with `/api/execution/jobs`. Availability is public. Other endpoints use the existing authenticated session. Send JSON from an allowed origin. Synchronous `/api/execution/run`, `/trace` under the same execution prefix and `/api/execution/capabilities` remain available subject to provider configuration. No resubmission to a legacy endpoint happens on queue failure.

| Method | Path | Response |
|---|---|---|
| GET | /availability | Live dispatcher lanes in `lanes`. A heartbeat does not verify downstream health. |
| POST | /trace or /run | 202 with `{"id":"…"}`. Optional `Idempotency-Key` must be a UUID. |
| GET | /{id} | Owner's record with result, status, error, attempts, timestamps and durationMs |
| DELETE | /{id} | Cancel if active and return current record |
| GET | /?limit=20&offset=0 | Newest first, 1–50 items, offset 0–100000, metadata only |

Example Java trace body

```json
{"language":"java","sourceCode":"public class Main { public static void main(String[] args) { System.out.println(42); } }","maxSteps":100,"timeoutMs":5000}
```

Source is limited to 32 KiB. Run mode accepts stdin up to 16 KiB, cpuTimeLimitSec from 0.1 to 5 and memoryLimitKb from 1024 to 128000. Provider clamps may apply. Java records at most 500 queued events and uses a trace timeout of at most 10 seconds. The overall deadline includes waiting and compilation. Duration measures first claim to terminal transition, including retries. It can be null for never-started jobs.

Reusing the same key and payload for the same owner returns the same ID during retention when the lane is online. Changed content returns 409. Expect 400 on validation errors, 401 without authentication, 404 for unknown or other users' jobs, 429 on quota or rate limits and 503 on saturation or missing workers. Honor Retry-After and reuse the original key after ambiguous responses. Check history after reconnecting. The Playground polls sequentially with backoff. Leaving the page stops polling. Explicit cancellation invalidates ownership and requests abort. External providers may finish already submitted work.

```mermaid
sequenceDiagram
  Browser->>API: POST trace with submission key
  API->>Postgres: Commit QUEUED under admission lock
  API-->>Browser: 202 and id
  API->>Redis: Publish id and attempt
  Redis->>Dispatcher: Deliver ticket
  Dispatcher->>Postgres: Claim lease
  Dispatcher->>JDI: Trace with deadline
  JDI-->>Dispatcher: Events and output
  Dispatcher->>Postgres: Conditional result write
  Browser->>API: GET by id
  API-->>Browser: Owner-scoped result
```

## Delivery and consistency

```mermaid
flowchart LR
  PG[(Ready rows)] --> S[API reconciliation every 1.5 s]
  S --> T[Java trace queue]
  S --> U[Per-language run queues]
  T --> A[Trace consumers]
  U --> B[Run consumers]
  A --> H[(Redis heartbeats)]
  B --> H
  H --> API[Availability]
```

A PostgreSQL advisory lock serializes admission, including quotas and idempotency. This can limit burst throughput. The queued row doubles as an outbox. API replicas repeat publication with a stable ID per attempt, including after Redis loss. Ranking by submission order within each owner favors first jobs in each batch. This is approximate fairness. Redis delivery is at least once. Duplicate claims fail the conditional update. A 15-second database lease renews every second. Database errors during renewal abort work. An expired or superseded token cannot settle a result. The program can still execute twice after a crash. Avoid side effects.

```mermaid
stateDiagram-v2
  [*] --> QUEUED
  QUEUED --> RUNNING: claim
  RUNNING --> QUEUED: retry or lease expiry
  RUNNING --> COMPLETED
  RUNNING --> FAILED: program error or attempts exhausted
  QUEUED --> CANCELLED
  RUNNING --> CANCELLED
  QUEUED --> TIMED_OUT
  RUNNING --> TIMED_OUT
```

Infrastructure exceptions use exponential delay with jitter starting at 0.5–1 second. Deterministic program errors settle immediately. Inspect exhausted jobs with `SELECT id, language, attempts, finished FROM executions WHERE status='FAILED' AND error='INFRASTRUCTURE'`. A new submission requires source again. Recovery and retention require an active API scheduler. All replicas must agree on prefix, lanes, limits and database. Clock synchronization matters for registration. Heartbeats update every four seconds and expire after fifteen.

## Local Docker setup

Use an isolated development checkout. In a fresh shell with Docker Compose v2 and Node 22, set private values. Keep DATABASE_URL empty for the bundled PostgreSQL and set DB_SSL=false for that local connection. Do not replace a password on an existing database volume. In Bash on a fresh installation use

```bash
random_key() { node -p "require('node:crypto').randomBytes(32).toString('hex')"; }
export JWT_SECRET=$(random_key) POSTGRES_PASSWORD=$(random_key)
export METRICS_TOKEN=$(random_key) GRAFANA_ADMIN_PASSWORD=$(random_key)
export QUEUE_LANES=java-trace ENABLE_JAVA_TRACING=true DB_SSL=false
export CLIENT_URL=http://localhost:5000
stack() { docker compose -f compose.yaml -f compose.queue.yaml -f compose.monitoring.yaml "$@"; }
stack config --quiet
stack build algolens java-trace-worker
stack up -d --wait
curl -fsS http://localhost:5000/api/execution/jobs/availability
curl -fsS -H "Authorization: Bearer $METRICS_TOKEN" http://localhost:5000/metrics
stack logs --tail=50 dispatcher
stack down
```

Keep secrets outside Git and reuse them across restarts. Omit the monitoring overlay if unused. The app serves port 5000. Restrict access to this local machine. Redis uses a private network, AOF volume and no eviction. PostgreSQL uses its own volume. For standalone processes build first, then run `npm --prefix backend run start:dispatcher` with EXECUTION_ROLE=dispatcher, PORT=5051, DATABASE_URL, REDIS_URL, QUEUE_LANES and corresponding provider settings. The API needs EXECUTION_ROLE=api and the same database, Redis and lane list. See [.env.example](../.env.example). Set a distinct prefix per environment. Java needs ENABLE_JAVA_TRACING=true on the dispatcher and a private JAVA_TRACE_WORKER_URL. The API flag also controls synchronous tracing. Leave experimental Judge0 run lanes off pending independent provider testing. Python and C++ tracing is unavailable.

Defaults are 50 active jobs globally, 4 per user, 2 consumers per lane per dispatcher, 3 attempts, a 90-second deadline and 24 hours of history. Tune with measured capacity and keep concurrency aligned with the two JDI slots per worker. Lower limits for slower hardware. Configure Redis with memory headroom. A disconnected worker or missing lane produces 503. Check dispatcher /live and /ready on 5051, the JDI /health endpoint internally, PostgreSQL connectivity, Redis memory and clock drift. During outages preserve the database and restart the scheduler before considering resubmission.

## Monitoring and Kubernetes

Prometheus serves localhost:9090 and Grafana localhost:3000. Verify the algoscope target, then open the five provisioned dashboards. Metrics require a separate bearer token of at least 32 characters. The API exports process counters and aggregate database gauges. Recent completions use a rolling minute. Aggregate database metrics are repeated on each API replica. Use max across replicas. Check rules with `stack exec prometheus promtool check config /etc/prometheus/prometheus.yml`. Configure Alertmanager routing separately. Container-level resource monitoring needs cluster telemetry.

```mermaid
flowchart TB
  Service --> API[Web replicas with HPA]
  API --> DB[(Persistent PostgreSQL)]
  API --> Redis[(Persistent Redis)]
  Redis --> D[Dispatcher replicas]
  D --> DB
  D --> W[JDI service and gVisor pods]
  API --> P[Scraped job gauges]
  P --> K[KEDA]
  K --> D
  K --> W
```

Start a local validation cluster with `minikube start --driver=docker --cni=calico --cpus=4 --memory=6144`. Verify context before applying anything. Use the existing [deployment guide](../DEPLOYMENT.md) for base secrets and image publishing. The queue overlay builds from base independently of AWS and self-hosted. Supply the algolens namespace, algolens-secrets including TLS DATABASE_URL, execution-coordination with REDIS_URL and METRICS_TOKEN via a secret manager, external durable stores, verified gvisor runtime and network enforcement. Set immutable image references for algolens and algolens-java-worker in a private overlay before deployment. The default local tags are for rendering only.

```bash
kubectl kustomize k8s/overlays/queue
kubectl get runtimeclass gvisor
kubectl apply --dry-run=server -k k8s/overlays/queue
kubectl apply --dry-run=server -f k8s/queue-scaling.yaml
kubectl -n algolens rollout status deployment/execution-dispatcher
kubectl -n algolens get pods,hpa,scaledobjects
```

Apply the prepared overlay using `kubectl apply -k "$PREPARED_OVERLAY"` only on the intended cluster. Scaling is optional. Install KEDA and configure a private Prometheus scrape job named algoscope. Check the serverAddress and query in k8s/queue-scaling.yaml before applying it. The two targets scale between 1 and 5 replicas using queued plus running Java jobs, two per replica. A Redis list length would miss prioritized jobs. Load-test service distribution and cold starts before raising limits. In staging, submit fixtures, restart a dispatcher with `kubectl -n algolens rollout restart deployment/execution-dispatcher`, and confirm one terminal record per ID. For rollback stop admissions, drain work, then use `kubectl -n algolens rollout undo deployment/execution-dispatcher` and the corresponding web and JDI revisions. Keep the additive schema.

## Automation

```mermaid
flowchart LR
  Git --> Checks[Typecheck and dependency audit]
  Checks --> Tests[Regression and Redis integration]
  Tests --> Build[Web and tracer build]
  Build --> Images[Docker builds and Trivy]
  Images --> Deploy[Existing deployment gates]
  Deploy --> Smoke[Rollout checks]
  Smoke -->|failure| Rollback
```

GitHub Actions adds the Redis gate and queue rendering. Existing Jenkins and cloud deployment paths remain independent of the optional queue rollout. Review [validation limits](../ENGINEERING_REPORT.md) before promoting any image.
