import fs from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { env } from "@/lib/env";

export async function runMigrations(adminConnectionString?: string) {
  const pool = new Pool({
    connectionString: adminConnectionString ?? env.databaseAdminUrl,
  });
  try {
    const client = await pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          filename TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      const migrationsDir = path.join(process.cwd(), "src", "db", "migrations");
      const files = (await fs.readdir(migrationsDir))
        .filter((f) => f.endsWith(".sql"))
        .sort();

      for (const file of files) {
        const existing = await client.query(
          "SELECT 1 FROM schema_migrations WHERE filename = $1",
          [file]
        );
        if (existing.rowCount && existing.rowCount > 0) {
          continue;
        }
        const sql = await fs.readFile(path.join(migrationsDir, file), "utf8");
        await client.query("BEGIN");
        try {
          await client.query(sql);
          await client.query(
            "INSERT INTO schema_migrations (filename) VALUES ($1)",
            [file]
          );
          await client.query("COMMIT");
          console.log(`[migrate] applied ${file}`);
        } catch (err) {
          await client.query("ROLLBACK");
          throw new Error(`Migrasi gagal pada ${file}: ${(err as Error).message}`);
        }
      }
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log("[migrate] selesai");
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
