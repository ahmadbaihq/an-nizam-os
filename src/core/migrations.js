import initialSchemaSql from '../../database/migrations/001_initial_schema.sql?raw';
import { splitSqlStatements } from './sql-utils.js';

export const LATEST_SCHEMA_VERSION = 1;

export const migrations = [
  {
    version: 1,
    name: 'initial_schema',
    statements: splitSqlStatements(initialSchemaSql)
  }
];

/**
 * Applies versioned migrations using idempotent SQL statements.
 *
 * NOTE: `@tauri-apps/plugin-sql` runs queries against a connection pool, so
 * multi-statement BEGIN/COMMIT transactions from JS are not guaranteed to stay
 * on a single connection. Every M0 statement is idempotent (CREATE IF NOT EXISTS
 * / INSERT OR IGNORE), so an interrupted run can safely retry on next launch.
 * Before M1 introduces complex destructive migrations, move migration execution
 * to Rust (`tauri_plugin_sql::Builder::add_migrations`).
 */
export async function runMigrations(db, migrationList = migrations) {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  for (const migration of migrationList) {
    const applied = await db.select(
      'SELECT version FROM schema_migrations WHERE version = $1',
      [migration.version]
    );
    if (applied.length) continue;

    for (const statement of migration.statements) {
      await db.execute(statement);
    }
    await db.execute(
      'INSERT INTO schema_migrations (version, name) VALUES ($1, $2)',
      [migration.version, migration.name]
    );
  }
}
