#!/usr/bin/env node
/**
 * Empty the e2e database before a suite run.
 *
 * The specs assume a clean database: they create a topic per run and target the
 * newest matching row, so leftovers from a previous run in the same database
 * turn into flaky "element(s) not found" failures. CI gets a fresh Postgres
 * service, but a local run reuses `nexus_e2e`, which is why this exists.
 *
 * Only ever truncates the database named in `DATABASE_URL` (the e2e stack sets
 * it in `e2e-server.sh`), and keeps drizzle's migration table so the API does
 * not re-run migrations into existing tables.
 *
 *   node e2e/reset-db.mjs        # called by e2e-server.sh
 */
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../../backend/package.json', import.meta.url),
);
const { Client } = require('pg');

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('reset-db: DATABASE_URL is required');
  process.exit(1);
}

const client = new Client({ connectionString: url });
await client.connect();
try {
  const { rows } = await client.query(
    `SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename NOT LIKE '\\_\\_drizzle%'`,
  );
  if (rows.length > 0) {
    const list = rows.map((row) => `"${row.tablename}"`).join(', ');
    await client.query(`TRUNCATE ${list} CASCADE`);
  }
  console.log(`reset-db: emptied ${rows.length} tables`);
} catch (error) {
  // No schema yet (first boot): the API migrates it, nothing to empty.
  console.log(`reset-db: skipped (${error.message})`);
} finally {
  await client.end();
}
