import Database from '@tauri-apps/plugin-sql';
import { LATEST_SCHEMA_VERSION, runMigrations } from './migrations.js';

let connection;

export function isTauriRuntime() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function initializeDatabase() {
  if (connection) return connection;
  connection = await Database.load('sqlite:an-nizam-os.db');
  // NOTE: `journal_mode = WAL` persists on the database file, while
  // `foreign_keys` and `busy_timeout` are per-connection pragmas in SQLite.
  await connection.execute('PRAGMA foreign_keys = ON');
  await connection.execute('PRAGMA journal_mode = WAL');
  await connection.execute('PRAGMA busy_timeout = 5000');
  await runMigrations(connection);
  return connection;
}

export async function verifyFoundation(db) {
  const migrationRows = await db.select(
    'SELECT version, name FROM schema_migrations WHERE version = $1',
    [LATEST_SCHEMA_VERSION]
  );
  const domainRows = await db.select(
    'SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active FROM domains'
  );
  const inboxRows = await db.select(
    'SELECT COUNT(*) AS pending FROM inbox_items WHERE processed_at IS NULL'
  );
  const taskRows = await db.select(
    "SELECT COUNT(*) AS active FROM tasks WHERE status NOT IN ('done', 'archived')"
  );
  const projectRows = await db.select(
    "SELECT COUNT(*) AS active FROM projects WHERE status = 'active'"
  );
  const fkRows = await db.select('PRAGMA foreign_keys');
  const jmRows = await db.select('PRAGMA journal_mode');

  return {
    schemaVersion: migrationRows[0]?.version ?? null,
    domainTotal: Number(domainRows[0]?.total ?? 0),
    domainActive: Number(domainRows[0]?.active ?? 0),
    inboxPending: Number(inboxRows[0]?.pending ?? 0),
    tasksActive: Number(taskRows[0]?.active ?? 0),
    projectsActive: Number(projectRows[0]?.active ?? 0),
    foreignKeys: Number(fkRows[0]?.foreign_keys ?? 0) === 1,
    journalMode: String(jmRows[0]?.journal_mode ?? 'unknown').toLowerCase()
  };
}
