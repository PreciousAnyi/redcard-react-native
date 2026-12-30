import { readFileSync } from 'node:fs';
import pg from 'pg';

export type Row = Record<string, any>;
export type Query = <T extends Row = Row>(text: string, params?: unknown[]) => Promise<T[]>;
export type Db = { q: Query; tx: <T>(work: (q: Query) => Promise<T>) => Promise<T>; close: () => Promise<void> };

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
// Any fixed number: it stops two servers from preparing the database at once.
const SETUP_LOCK = 727402;

/** Postgres when DATABASE_URL is set, otherwise an in-memory Postgres for local work and tests. */
export async function openDb(url?: string): Promise<Db> {
  if (!url) {
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite();
    await lite.exec(SCHEMA);
    return {
      q: async (text, params) => (await lite.query(text, params)).rows as any,
      tx: (work) => lite.transaction((t) => work(async (text, params) => (await t.query(text, params)).rows as any)),
      close: () => lite.close(),
    };
  }
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (error) => console.error('[db]', error.message));
  const tx: Db['tx'] = async (work) => {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const result = await work(async (text, params) => (await client.query(text, params)).rows);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  };
  await tx(async (q) => {
    await q('select pg_advisory_xact_lock($1)', [SETUP_LOCK]);
    await q(SCHEMA);
  });
  return { q: async (text, params) => (await pool.query(text, params)).rows, tx, close: () => pool.end() };
}
