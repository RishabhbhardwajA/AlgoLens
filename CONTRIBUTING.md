# Contributing to AlgoScope

Use Node 22, npm, JDK 21 or compatible with javac and jdk.jdi, and Chrome for browser tests. Keep credentials in an untracked environment. Use disposable local services for integration tests. From the repository root in Bash run

```bash
npm ci
npm run typecheck
npm test
npm run build
npm --prefix frontend run test:browser
npm audit --omit=dev
git diff --check
```

Run `npm run dev` for the web app and API. For the queue suite, start a separate local Redis instance and use only fixed, trusted Java fixtures. These tests launch local Java processes without public sandbox isolation.

```bash
docker run -d --rm --name algoscope-test-redis -p 127.0.0.1:16389:6379 redis:8.0.5-alpine
export TEST_REDIS_URL=redis://127.0.0.1:16389
QUEUE_BROWSER=1 npm --prefix backend run test:queue
docker stop algoscope-test-redis
```

The queue suite defaults to in-memory PGlite. For PostgreSQL set QUEUE_TEST_DATABASE_URL to a disposable local database. The test creates a unique schema and leaves it for inspection. For the crash test, keep Redis running, create a fresh local database with `createdb -h 127.0.0.1 algoscope_crash_test`, set QUEUE_TEST_DATABASE_URL to its loopback URL including credentials, and run `npx --no-install tsx backend/tests/queueCrash.ts` after building. The crash test uses normal migrations and terminates its own dispatcher children. Use a dedicated empty database since the scheduler reconciles all rows.

Keep schema changes additive. Generate migrations with `npm --prefix backend run db:generate` and review SQL, foreign keys and indexes. Cover state races, ownership and invalid inputs. Preserve existing lesson IDs, playback behavior and API compatibility. Include tested versions, limitations and [benchmark methodology](BENCHMARKS.md) with changes. See [security reporting](SECURITY.md).
