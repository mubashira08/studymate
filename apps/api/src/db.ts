import { Pool, PoolClient } from 'pg';
import { env } from './env';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

pool.on('connect', () => {
  console.log('[db] connected to PostgreSQL');
});

pool.on('error', (err: Error) => {
  console.error('[db] unexpected pool error:', err.message);
});

export async function query(text: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }> {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    return { rows: result.rows, rowCount: result.rowCount };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[db] query error: ${message}`);
    console.error(`[db] query: ${text}`);
    console.error(`[db] params: ${JSON.stringify(params)}`);
    throw err;
  } finally {
    const duration = Date.now() - start;
    if (duration > 1000) {
      console.warn(`[db] slow query (${duration}ms): ${text.substring(0, 100)}`);
    }
  }
}

export async function transaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

