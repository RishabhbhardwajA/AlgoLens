# AlgoScope — Complete DevOps, Docker & Kubernetes Deployment Guide

> **Audience:** Computer Science Students, Full-Stack Engineers & DevOps Practitioners  
> **Repository:** AlgoScope Interactive DSA Platform

---

## 1. System & Production Architecture

AlgoScope utilizes a unified, single-container production architecture. Rather than running separate frontend and backend servers behind an external reverse proxy, Node.js and Express serve both the authenticated REST API (`/api/*`) and the precompiled React single-page application (SPA) (`/*`).

```text
               User Browser (Desktop / Mobile)
                              │
                              ▼ Port 5000
    ┌─────────────────────────────────────────────────────┐
    │          Express 5 Web & API Server                 │
    │                                                     │
    │  ├── Security Middleware (OWASP, CSP, Rate-Limit)   │
    │  ├── /api/health    ──► Lightweight unauth probe    │
    │  ├── /api/auth/*    ──► Passport.js & JWT auth      │
    │  ├── /api/user/*    ──► Bookmarks, progress, profile│
    │  └── /*             ──► express.static(dist) + SPA  │
    └─────────────────────────┬───────────────────────────┘
                              │
                              ▼ PostgreSQL connection pool
    ┌─────────────────────────────────────────────────────┐
    │          PostgreSQL                                  │
    │  Connection: DATABASE_URL                             │
    │  Schema and migrations: Drizzle                       │
    └─────────────────────────────────────────────────────┘
```

---

## 2. DevOps Core Concepts (Student Mentor Guide)

To help you understand how modern cloud infrastructure works, here is how standard DevOps concepts map directly to this project:

| Concept | Industry Definition | Role in AlgoScope |
| :--- | :--- | :--- |
| **Image** | A read-only, immutable package containing code, runtime, system tools, and dependencies. | `algolens:local` — built using `Dockerfile`, containing Alpine Linux, Node 22, and compiled dist files. |
| **Container** | A running, isolated instance of an image sharing the host OS kernel. | `algolens-app` — the active running process hosting Express on port 5000. |
| **Pod** | The smallest deployable computing unit in Kubernetes, containing one or more containers. | `algolens-deployment-xxxx-yyyy` — holds the AlgoScope container, temporary volume, and storage mounts. |
| **Deployment** | A Kubernetes controller that declares desired state, replicas, rollout strategy, and updates. | `algolens-deployment` manages rolling updates and works with the HPA. |
| **Service** | A stable network abstraction (IP and DNS name) routing traffic to dynamic Pod IPs. | `algolens-service` — provides a stable `ClusterIP` pointing to port 5000 of matching AlgoScope pods. |
| **ConfigMap** | Stores non-sensitive configuration keys and values outside container images. | `algolens-config` sets the web origin, API port, and worker URL. |
| **Secret** | Stores sensitive credentials separately from configuration. | `algolens-secrets` provides `DATABASE_URL`, `JWT_SECRET`, and provider credentials. |
| **CI/CD Pipeline** | Automated validation, build, scan, and publication. | GitHub Actions tests both workspaces, scans both images, and pushes the verified images to ECR. |

---

## 3. Local Docker Workflow

### Prerequisites
- Docker Engine or Docker Desktop installed.

### 1. Build the Multi-Stage Production Image
The `Dockerfile` executes `npm test` as a build gate. If any test fails, image creation terminates immediately:
```bash
docker build -t algolens:local .
```

### 2. Configure Local Environment
Copy `.env.example` to create your local `.env` file and generate a secure JWT secret:
```bash
cp .env.example .env
```
Generate a 48-byte cryptographically random secret:
```bash
# On Linux / macOS / Git Bash:
openssl rand -base64 48

# On Windows PowerShell:
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"
```
Paste this into your `.env` file under `JWT_SECRET`.
Set a unique `POSTGRES_PASSWORD` before exposing the application beyond local development.

### 3. Run with Docker Compose
```bash
# Start container in detached background mode
docker compose up -d

# Verify container status and health
docker compose ps

# Inspect real-time application logs
docker compose logs -f
```

### 4. Verify Database Persistence Across Restarts
To verify the Compose PostgreSQL database persists across container updates:
1. Open `http://localhost:5000` and register a new test user.
2. Stop and recreate the container:
   ```bash
   docker compose down
   docker compose up -d
   ```
3. Refresh `http://localhost:5000` and log in again. The named volume `algolens-pg-data` stores PostgreSQL data independently of the containers.

---

## 4. Kubernetes Deployment Guide

### PostgreSQL and scaling

Set `DATABASE_URL` for every API replica. Size `DB_POOL_MAX` against the database connection budget and allow two connections during startup migrations. When TLS is enabled, the API verifies the server hostname and certificate. For a private database CA, mount its PEM bundle in the API container and set `sslrootcert` in `DATABASE_URL` to the mounted path.

### 1. Start Local Cluster
```bash
# Minikube
minikube start

# Or kind
kind create cluster --name algolens
```

### 2. Load Local Image into Cluster
```bash
# If using Minikube:
minikube image load algolens:local

# If using kind:
kind load docker-image algolens:local --name algolens
```

### 3. Create Namespace & Imperative Secret
Never commit secret values to Git:
```bash
# 1. Create namespace
kubectl apply -f k8s/base/namespace.yaml

# 2. Inject real random secret
kubectl create secret generic algolens-secrets \
  --namespace algolens \
  --from-literal=DATABASE_URL="$DATABASE_URL" \
  --from-literal=JWT_SECRET="$(openssl rand -base64 48)"
```

### 4. Deploy Manifests using Kustomize
```bash
# Use aws for EKS, or select self-hosted for the Nginx overlay.
# Configure the overlay's image names, public domain, and TLS settings first.
kubectl apply --dry-run=server -k k8s/overlays/aws

# Deploy to cluster
kubectl apply -k k8s/overlays/aws
```

### 5. Access the Application via Port-Forwarding
```bash
kubectl port-forward service/algolens-service 5000:5000 -n algolens
```
Open `http://localhost:5000`.

### 6. Inspecting Health Probes
AlgoScope defines three health probes in `deployment.yaml`:
- **`startupProbe`**: Gives Node.js up to 30 seconds to boot before checking readiness.
- **`readinessProbe`** checks PostgreSQL connectivity at `/api/health`.
- **`livenessProbe`** checks HTTP process responsiveness at `/api/live`.

Check probe status:
```bash
kubectl describe pod -l app.kubernetes.io/name=algolens -n algolens
```

---

## 5. Security & Sandbox Boundary Documentation

AlgoScope implements a multi-layered defense-in-depth model:

### 1. Production JWT Enforcement
- Startup validation in `backend/src/config/env.ts` enforces that when `NODE_ENV === "production"`, `JWT_SECRET` must be set, must not match documented public examples, and must be at least 32 characters long.
- Missing or weak secrets trigger immediate fatal exit (`process.exit(1)`).

### 2. Custom-Code Worker Thread Isolation
- Untrusted user code executed in the Playground is evaluated inside a dedicated Web Worker (`customCodeWorker.ts`).
- **Watchdog Timeout:** A 2,500ms timer runs on the main thread. If user code contains an infinite loop (e.g. `while(true){}`), `worker.terminate()` destroys the worker thread, preventing UI lockups.
- **Network API Lockdown:** In the worker global scope, `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, and `importScripts` are overridden to throw explicit security violation errors.
- **Scope Shadowing:** `new Function()` parameters shadow `window`, `document`, `localStorage`, and `sessionStorage` as `undefined`.

### 3. Content Security Policy (CSP)
- Production Express and Vercel responses give the compiled playground worker its own CSP with `connect-src 'none'` and `worker-src 'none'`. Apply the same header when serving the build from another static host.

### 4. Security Boundary Notice
> [!NOTE]
> Client-side Web Workers provide **thread isolation and computational timeout protection** against accidental infinite loops. They are not a hardware-isolated kernel sandbox. User code never executes on the Express server process.

---

## 6. Backup & Disaster Recovery

### PostgreSQL backups

Run this from a shell that preserves binary output, such as Bash or PowerShell 7.4+.

```bash
docker compose exec -T postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > algolens.dump
```

### Restore verification

Provision an empty test database and set `RESTORE_DATABASE_URL` to it. Verify the restored data and application workflows before using a backup for recovery. For managed PostgreSQL, enable snapshots or point-in-time recovery and rehearse recovery in a separate instance.
```bash
pg_restore --exit-on-error --no-owner --dbname="$RESTORE_DATABASE_URL" algolens.dump
```
