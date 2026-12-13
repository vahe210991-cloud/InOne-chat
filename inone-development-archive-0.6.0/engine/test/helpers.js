// Отдельная схема PostgreSQL на каждый тест: тесты не мешают друг другу и не оставляют мусора.
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createStore } from '../src/store.js';

const SCHEMA_SQL = new URL('../src/schema.sql', import.meta.url);

export async function testDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL не задан');
  const name = `t_${randomBytes(6).toString('hex')}`;
  const admin = new pg.Pool({
    connectionString: url,
    max: 1,
    connectionTimeoutMillis: 10_000,
    options: '-c statement_timeout=15000 -c lock_timeout=5000',
  });
  let pool;
  let schemaCreated = false;
  try {
    await admin.query(`CREATE SCHEMA ${name}`);
    schemaCreated = true;
    pool = new pg.Pool({
      connectionString: url,
      max: 40,
      connectionTimeoutMillis: 10_000,
      query_timeout: 35_000,
      options: `-c search_path=${name} -c statement_timeout=30000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=15000`,
    });
    pool.on('error', (error) => {
      console.error(`[testDatabase ${name}] idle PostgreSQL client error: ${error.message}`);
    });
    await pool.query(await readFile(SCHEMA_SQL, 'utf8'));
  } catch (error) {
    try { if (pool) await pool.end(); } catch {}
    try { if (schemaCreated) await admin.query(`DROP SCHEMA IF EXISTS ${name} CASCADE`); } catch {}
    try { await admin.end(); } catch {}
    throw error;
  }

  return {
    pool,
    async close() {
      let cleanupError = null;
      try { await pool.end(); } catch (error) { cleanupError = error; }
      try { await admin.query(`DROP SCHEMA IF EXISTS ${name} CASCADE`); }
      catch (error) { cleanupError ??= error; }
      try { await admin.end(); } catch (error) { cleanupError ??= error; }
      if (cleanupError) throw cleanupError;
    },
  };
}

/** Хранилище на отдельной схеме PostgreSQL для одного теста, если задан DATABASE_URL. Иначе null: тест идёт в памяти. */
export async function storeForTest(pinPepper, storeOptions = {}) {
  if (!process.env.DATABASE_URL) return null;
  const db = await testDatabase();
  return { store: createStore({ pool: db.pool, pinPepper, ...storeOptions }), pool: db.pool, close: () => db.close() };
}
