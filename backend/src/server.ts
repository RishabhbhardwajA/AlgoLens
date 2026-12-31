import app from "./app.js";
import { startScheduler, shutdown } from "./jobs/queue.js";
import {
  ensureDatabaseReady,
  closeDatabase,
  cleanupExpiredAuthRecords,
  getDbDriverInfo,
} from "./db/connection.js";
import { validateEnvironment } from "./config/env.js";

// Validate environment configuration (rejects missing/weak/example JWT_SECRET in production)
const config = validateEnvironment();
if (config.EXECUTION_ROLE !== "api") throw new Error("Invalid API role");
const PORT = config.PORT;

let server: ReturnType<typeof app.listen> | null = null;
let dbCleanupTimer: NodeJS.Timeout | null = null;
let shuttingDown = false;

function gracefulShutdown(signal: string, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (dbCleanupTimer) {
    clearInterval(dbCleanupTimer);
    dbCleanupTimer = null;
  }
  console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);

  const finalize = async () => {
    try {
      await shutdown();
      await closeDatabase();
      console.log("🐘 PostgreSQL connection pool closed cleanly.");
    } catch (err) {
      console.error("Error closing PostgreSQL database during shutdown:", err);
    }
    console.log("✅ Graceful shutdown completed.");
    process.exit(exitCode);
  };

  if (server) {
    server.close(() => {
      console.log("🔌 HTTP server closed.");
      void finalize();
    });
  } else {
    void finalize();
  }

  // Force shutdown if requests do not terminate within 10 seconds
  setTimeout(() => {
    console.error("⚠️ Graceful shutdown timed out (10s limit). Forcing exit.");
    process.exit(1);
  }, 10000).unref();
}

process.on("unhandledRejection", (reason) => {
  console.error("[AlgoScope UnhandledRejection]:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("[AlgoScope UncaughtException]:", err);
  gracefulShutdown("uncaughtException", 1);
});

process.on("SIGTERM", () => gracefulShutdown("SIGTERM", 0));
process.on("SIGINT", () => gracefulShutdown("SIGINT", 0));

async function bootstrap() {
  await ensureDatabaseReady();
  startScheduler();
  const dbInfo = getDbDriverInfo();

  await cleanupExpiredAuthRecords();
  dbCleanupTimer = setInterval(() => {
    void cleanupExpiredAuthRecords();
  }, 6 * 60 * 60 * 1000);
  dbCleanupTimer.unref();

  server = app.listen(PORT, () => {
    console.log(`🚀 AlgoScope Backend Server running on http://localhost:${PORT}`);
    console.log(`🐘 Database initialized cleanly (driver: ${dbInfo.driver})`);
    console.log(`🔒 Authentication & User API active at http://localhost:${PORT}/api/auth`);
  });

  // Slowloris & hung-connection protection (allow 45s for remote worker / compiler cold starts)
  server.keepAliveTimeout = 5000;
  server.headersTimeout = 15000;
  server.requestTimeout = 45000;

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`❌ Port ${PORT} is already in use. Exiting cleanly.`);
    } else {
      console.error("❌ HTTP server fatal error:", err);
    }
    gracefulShutdown("serverError", 1);
  });
}

bootstrap().catch((err) => {
  console.error("❌ Failed to initialize AlgoScope backend:", err);
  process.exit(1);
});
