import { ensureDatabaseReady, closeDatabase, getDbDriverInfo } from "./connection.js";

async function runMigrate() {
  console.log("Applying PostgreSQL Drizzle migrations...");
  await ensureDatabaseReady();
  const info = getDbDriverInfo();
  console.log(`✓ Migrations applied cleanly (driver: ${info.driver}).`);
}

runMigrate()
  .catch((err) => {
    console.error("❌ Migration failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
