# AlgoLens production audit · 12 December 2026

## Executive summary

The audit covered the React/Vite application, Express routes and middleware, authentication and authorization, the Drizzle/PostgreSQL repositories, the browser and Java execution paths, provider integrations, Docker, Kubernetes, Jenkins, GitHub Actions, and Vercel. Existing learning, profile, and execution workflows were preserved through their normal entry points. No schema migration, production data change, or deployment was performed.

The application uses a React SPA, an Express API with cookie/JWT authentication, and PostgreSQL for account and learning data. Java tracing runs in a separate worker. Other server-side languages use remote execution providers, and JavaScript can run in a browser worker. The repository has no payment or file-upload workflow. [OWASP Top 10](https://top10.owasp.org/) · [OWASP API Security Top 10](https://owasp.org/API-Security/)

## Findings and fixes

| Severity | Finding | Implemented fix |
| --- | --- | --- |
| High | Reset-token consumption and credential updates were separate writes. Concurrent submissions could both update the password. | Consume an unused, unexpired token and change the password in one PostgreSQL transaction. HTTP regression coverage verifies that only one concurrent request succeeds and its password is the one persisted. |
| High | Signup verification, resend, and lockout operations could act on different versions of an OTP. The resend cooldown was checked before writing. | Bind verification and attempt updates to the checked OTP, enforce expiry and attempt count at consumption, and enforce cooldown during the database write. Preserve an already-established local password. |
| High | Browser writes relied on CORS response filtering, and production included development loopback origins. | Use the configured frontend origins, accept loopback origins in development, and reject browser mutations from other origins before parsing the request body. |
| High | Playground could fall back to evaluating code on the browser UI thread after worker startup failed. The production worker lacked a separate CSP. | Fail cleanly in browsers without a working worker and serve the compiled worker with restrictions on network requests, script loading, and nested workers. |
| High | React Router and DOMPurify triggered high-severity npm advisories. Monaco was loaded from a CDN, independently of the application lockfile. | Pin the patched Router resolution, use patched DOMPurify, and serve Monaco and its workers from the app build. |
| High | Enabling PostgreSQL TLS could disable certificate verification depending on the connection string. | Normalize configured TLS connections to `sslmode=verify-full`. Mount a trusted CA bundle for endpoints using a private CA. |
| High | Both Kubernetes overlays failed standard Kustomize rendering. | Extend the shared base from each overlay, keep ingress and image overrides with their target, and render both overlays in CI. |
| Medium | Startup migrations could race across replicas. Liveness depended on a database call and shared the API rate limit. | Serialize startup migrations using a transaction-scoped PostgreSQL lock. Give liveness and readiness separate endpoints and run both outside API rate limiting. |
| Medium | Local Java timeouts could race with child-process cleanup on Windows. Short remote timeouts also left too little time for compilation. | Add a JVM watchdog and cleanup on error, retain an outer process-tree deadline, retry temporary-directory cleanup, and budget compilation separately from tracing. |
| Medium | OAuth callback query values could appear in request logs. New bcrypt passwords could exceed bcrypt's 72-byte input limit. | Log URL paths without queries and enforce the UTF-8 byte limit for signup and password changes. Existing login validation still accepts previously supported input lengths. |
| Medium | Compose published PostgreSQL on every host interface. The Kubernetes worker policy allowed DNS egress that Java tracing does not require. | Bind the Compose database host port to loopback and deny pod-network egress from the Java worker. |
| Low | Eager route imports inflated the initial load. Build recipes repeatedly compiled Java. Unknown API paths could fall through to generic HTML errors. | Lazy-load secondary routes, cache fingerprinted assets, compile Java once per image build, and return JSON for missing API paths. |

## Performance

| Vite build metric | Baseline | Updated |
| --- | ---: | ---: |
| Entry script, gzip | 305.48 kB | 131.25 kB |
| Entry script and scripts preloaded by the homepage, gzip | 305.48 kB | 159.38 kB |

Initial JavaScript identified by the generated homepage fell about 48%. These are gzip estimates for built assets. Editor routes load their own code, and locally bundled Monaco still produces large route-specific chunks and a TypeScript worker. Core Web Vitals, real traffic latency, and database query timings remain unmeasured.

## Files

- Backend runtime changes are in `app.ts`, `config/env.ts`, `db/connection.ts`, `middleware/logger.ts`, `middleware/security.ts`, `repositories/contracts.ts`, `repositories/userRepository.ts`, `routes/index.ts`, `services/authService.ts`, `services/execution/javaTraceProvider.ts`, `tracer/java/com/algolens/tracer/JavaTracer.java`, `utils/processTree.ts`, and `validators/authValidators.ts`.
- Frontend changes are in `App.tsx`, `components/CodeEditor/CodeEditorPanel.tsx`, `engine/customCodeRunner.ts`, and `types/css.d.ts`. Dependency and script changes are in `package.json`, `frontend/package.json`, and `package-lock.json`.
- Regression checks are in `backend/tests/api.test.ts`, `backend/tests/execution.test.ts`, and `frontend/tests/executionEngine.test.ts`.
- Deployment changes are in both Dockerfiles, `compose.yaml`, `vercel.json`, `.github/workflows/ci.yml`, and the Kubernetes base and overlay Kustomizations. The two ingress files moved from `k8s/base/` to the corresponding AWS and self-hosted overlays. Base deployment probes and worker network policy were updated.
- Documentation changes are in `README.md`, `k8s/README.md`, and `docs/deployment.md`. This audit report is new.

Kubernetes resource inventories now come from one shared base. Both container builds use the existing tracer build command once.

## Validation

- `npm test` exited successfully after the final tracer build. It ran 12 repository and authentication checks, 21 HTTP checks, 16 language-execution checks, and all four frontend suites. Database tests used isolated PGlite. Java tracing and timeout cleanup used the installed JDK directly on Windows.
- `npm run typecheck`, the frontend production build, and the final backend production build passed. Both Kubernetes overlays rendered with `kubectl kustomize`. Compose configuration, Drizzle migration metadata, the npm lockfile dry run, and `git diff --check` passed. The repository has no configured lint or formatter command.
- The npm production scan reported zero vulnerabilities. The full npm scan reported four moderate entries in the development-only Drizzle Kit esbuild dependency chain. The forced npm fix would downgrade Drizzle Kit across incompatible versions.

The browser tool could not attach its webview. The HTTP tests verify static worker headers and routed HTML. A full interactive editor and browser-worker smoke test remains open. The Docker daemon was unavailable, so container builds, Trivy scans, and runtime isolation still require CI or staging. External PostgreSQL, including certificate handling and concurrent startup, and live OAuth, email, AI, and compiler provider credentials were outside the isolated run.

## Release readiness and remaining risks

**Staging candidate. Production sign-off is pending.** Validate both images and the target overlay against a staging cluster. Confirm that the cluster enforces NetworkPolicy and that the worker stays on an internal network. Run the editor, sign-in, mail delivery, Gemini, and language-provider smoke tests with staging configuration. Verify a PostgreSQL backup by restoring it into a separate database.

Set the public frontend origin in `CLIENT_URL` and configure `PUBLIC_APP_URL` if distinct. If PostgreSQL uses a private CA, mount the bundle and set `sslrootcert` in the connection URL before rollout. Use the environment-specific Kubernetes overlay and supply its domain, TLS, and registry settings.

The Java worker still shares an operating-system user and container across traces. Per-job isolation would require a deployment architecture decision for publicly exposed untrusted execution. Request limits remain per API replica and depend on the proxy topology. JWTs held before a password reset can remain valid until their expiry. These controls warrant review before broader production exposure.
