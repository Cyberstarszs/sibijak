import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import { env } from "@/lib/env";

declare global {
  // eslint-disable-next-line no-var
  var __sipjakiPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!globalThis.__sipjakiPool) {
    globalThis.__sipjakiPool = new Pool({
      connectionString: env.databaseUrl,
      max: 20,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalThis.__sipjakiPool;
}

export interface DbContext {
  role: "ADMIN_DINAS" | "PUBLIK" | "ANONIM" | "SYSTEM";
  userId?: string | null;
  pemohonId?: string | null;
  ticket?: string | null;
}

/**
 * Menjalankan transaksi atomik dengan konteks RLS PostgreSQL (INV-ISO / INV-12).
 * Selalu menggunakan koneksi dari role non-superuser `sipjaki_app` (NOBYPASSRLS).
 */
export async function withTx<T>(
  ctx: DbContext,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.current_role', $1, true), set_config('app.current_user_id', $2, true), set_config('app.current_pemohon_id', $3, true), set_config('app.current_ticket', $4, true)",
      [
        ctx.role,
        ctx.userId ?? "",
        ctx.pemohonId ?? "",
        ctx.ticket ?? "",
      ]
    );
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function queryTx<T extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return client.query<T>(sql, params);
}
