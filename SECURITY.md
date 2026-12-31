# AlgoScope security

## Execution trust boundaries

Keep remote lanes disabled on public installations until the runtime and provider pass independent isolation tests. Local Compose is for trusted fixtures. A Java process shares a worker with other traces. A read-only root, process limits, private temp directories and denied egress reduce exposure but do not isolate tenants from each other. Use disposable per-job sandboxes with per-job resource limits and verified filesystem and network policies before accepting hostile programs. The optional cluster overlay requires the gvisor RuntimeClass. Confirm enforcement on each node and CNI.

Keep the JDI HTTP port private. Give only the trusted dispatcher and API access to their own Redis namespace and database. Use authenticated TLS connections, encryption at rest, rotated secrets and restricted backups. Never mount a Docker socket. The browser Web Worker runs code in the user's browser context. Avoid executing third-party scripts with access to a signed-in origin. External providers may retain source, stdin and results. Inspect their policies before enabling them.

Queue payloads contain source while active. Terminal updates clear payloads, but diagnostics and output can contain source. Default retention is 24 hours with cleanup while the scheduler is running. Protect metrics with a separate random bearer token and private networking. See the [operations guide](docs/distributed-execution.md).

Report security issues privately through [the repository advisory form](https://github.com/RishabhbhardwajA/AlgoLens/security/advisories/new). Include the affected component and version. Keep credentials and private source files out of reports and logs.

## Application controls

The API uses Helmet, a browser mutation origin allowlist, bounded parsers, Zod, authenticated ownership checks and parameterized Drizzle queries. Local passwords use bcrypt. New HS256 session tokens are bound to the credential state, so a password change or reset invalidates those tokens. Tokens issued before the credential claim was introduced keep their original expiry. Logout clears the browser cookie. Central invalidation of copied tokens at logout would require persistent session revocation.

Use a strong environment-injected JWT secret and configure trusted proxy hops or CIDRs for each environment. A proxy deployment must overwrite incoming forwarded identity headers and prevent direct untrusted traffic from reaching the app. Existing application rate limits are per API process. Enforce shared public quotas at the ingress or gateway before scaling the public execution endpoints.

## Execution boundary

The browser worker has a deadline, rejects unavailable workers without running source on the UI thread, and receives a dedicated CSP in the production build. Treat local code as user-authorized input only. Browser tests verify benign execution.

The isolated Java service uses a non-root UID, a per-run temporary directory, a limited subprocess environment, POD/service boundaries, byte and step limits, bounded concurrency, and a process-tree deadline. Kubernetes disables automatic service-account token mounting and denies worker egress. The runtime must enforce that NetworkPolicy. Compose keeps the worker on an internal network and caps processes. Standard containers still share a worker UID, kernel, and parts of the runtime environment across jobs. For public hostile multi-tenant workloads, use a validated per-job runtime boundary with resource controls, for example a suitable gVisor or microVM deployment. Treat this as a release gate.

Provider-backed runs have the provider's trust boundary. Only route private code to services authorized to receive it. Application logs use server-generated request IDs and avoid request parameters. Live deployment logging, runtime isolation, and shared public limits require staging evidence.

Review references [OWASP Top 10](https://top10.owasp.org/), [OWASP API Security Top 10](https://owasp.org/API-Security/), [OWASP ASVS](https://github.com/OWASP/ASVS), and [Kubernetes security checklist](https://kubernetes.io/docs/concepts/security/security-checklist/).
