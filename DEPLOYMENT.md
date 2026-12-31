# AlgoScope deployment and operations

## Local verification

```sh
npm ci
npm run typecheck
npm run build
npm test
npm --prefix frontend run test:expansion
npm --prefix frontend run test:browser
npm audit --audit-level=high
npm audit --omit=dev
docker compose --env-file .env.example config --quiet
kubectl kustomize k8s/overlays/aws
kubectl kustomize k8s/overlays/self-hosted
```

Use Node 22.12 or newer and a JDK with `java` and `javac` on PATH. The browser test needs Chrome, or set `PLAYWRIGHT_CHANNEL=msedge` to use Edge. It serves the built frontend from a temporary local Express server and uses ephemeral PGlite.

`npm test` includes the expanded algorithm suite. GitHub Actions runs the browser smoke test against the production bundle. Jenkins runs the frontend and backend test commands. The expansion requires no service, migration, or additional environment variable. The [test report](TEST_REPORT.md) tracks container checks and hosted verification.

## Compose

Copy `.env.example` to `.env`. Set a random `JWT_SECRET`, unique PostgreSQL credentials, and `CLIENT_URL=http://localhost:5000` for Compose-only browsing. Leave `DATABASE_URL` empty to use the internal Compose hostname. Set an explicit URL with URL-encoded credentials when the password contains URI delimiters or when using a separate database. Configure a verified `EMAIL_FROM` and a provider for delivery. Enable Java tracing in environments that have verified worker isolation.

```sh
docker compose up --build -d
docker compose ps
curl --fail http://localhost:5000/api/health
docker compose logs --tail=100 algolens
```

The PostgreSQL volume is `algolens-pg-data`. See [backup and recovery](docs/deployment.md#6-backup--disaster-recovery). Restore into a separate empty test database and verify the application before replacing production data.

## Hosted environments

- **AWS and self-hosted Kubernetes.** Configure the overlay’s ingress host, certificate, images, and `CLIENT_URL`. Populate the existing `algolens-secrets` with the PostgreSQL URL and JWT secret through the deployment secret store. Add verified email and OAuth configuration if enabled. Configure a private PostgreSQL CA with `sslrootcert` when appropriate. Verify the runtime enforces NetworkPolicy before enabling Java tracing. Use the deployment-specific [Kubernetes instructions](k8s/README.md).
- **GitHub Actions.** Set `ENABLE_EKS_DEPLOY=true` and set `PRODUCTION_HEALTH_URL` to the public HTTPS readiness URL ending in `/api/health` after configuring the `production` environment with required reviewers and branch restrictions. Bind IAM OIDC trust to the intended repository and environment. Images use commit tags. The deploy job records the current images and restores them if apply, rollout or public health verification fails. Use the previous full release manifests if configuration also needs to be reverted.
- **Jenkins.** Configure the credentials described in [Jenkinsfile](Jenkinsfile). Deploy is opt-in, requires `main`, and rejects test or scan bypasses. Restrict permission to start deployment jobs to release operators.
- **Vercel split hosting.** Set the build variable `BACKEND_ORIGIN` to the actual HTTPS origin of Express. Use `npm --prefix frontend run build` and output directory `frontend/dist` if the Vercel project root is the repository root. Configure `CLIENT_URL` and `PUBLIC_APP_URL` on the API, and register the exact Google callback used in that environment. Keep the existing registered callback valid through any domain cutover. [Vercel programmatic configuration](https://vercel.com/docs/project-configuration/vercel-ts)

Java tracing starts disabled in the default deployment configuration. Set `ENABLE_JAVA_TRACING=true` in the trusted environment after verifying the worker isolation. For Kubernetes, set it in the chosen overlay’s ConfigMap.

For an authorized staging cluster, set `OVERLAY=k8s/overlays/aws` or `OVERLAY=k8s/overlays/self-hosted` after configuring the overlay.

```sh
kubectl apply --dry-run=server -k "$OVERLAY"
kubectl apply -k "$OVERLAY"
kubectl rollout status deployment/algolens-deployment -n algolens --timeout=180s
kubectl rollout status deployment/algolens-java-worker -n algolens --timeout=120s
curl --fail "$PUBLIC_APP_URL/api/health"
```

Run the staging sign-in, mail delivery, private worker, configured run provider, editor, and database persistence checks. Retain known-good immutable image tags. If an approved rollback is needed, verify schema compatibility and reapply the last known-good release manifests or use `kubectl rollout undo` for the affected deployments. Recheck both rollouts and readiness. Keep database recovery separate from application rollout.

## Operational checks

| Symptom | First checks |
| --- | --- |
| Readiness 503 while liveness passes | Database service, TLS CA, connection budget and migration startup logs |
| HTTP 429 | Request ID, matched route and response headers. Confirm the correct proxy and rate-limit scope |
| Java trace unavailable | Enabled capability, internal worker health, concurrency saturation and runtime NetworkPolicy |
| Login or mail failure | Canonical client origin, OAuth registration, sender verification and provider status |
| Increased route latency | JSON request duration, HTTP status rates, pool saturation and compiler workload |

Track API success rate and latency separately from planned 429 responses. Track trace timeouts and worker saturation as separate indicators. The local benchmark does not establish a production SLO. Collect representative staging and production traffic measurements before committing to latency or availability targets.
