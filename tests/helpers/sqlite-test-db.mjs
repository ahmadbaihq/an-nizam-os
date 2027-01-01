import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ensureTableColumns } from '../../src/core/ids.js';
import { splitSqlStatements } from '../../src/core/sql-utils.js';

export const v1Sql = fs.readFileSync(path.resolve('database/migrations/001_initial_schema.sql'), 'utf8');
export const v2Sql = fs.readFileSync(path.resolve('database/migrations/002_m1_core.sql'), 'utf8');

export const V2_TASK_EXTRA_COLUMNS = [
  { name: 'project_id', definition: 'TEXT REFERENCES projects(id) ON DELETE SET NULL' },
  { name: 'next_action', definition: 'TEXT' },
  { name: 'estimated_minutes', definition: 'INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0)' },
  { name: 'blocker_note', definition: 'TEXT' }
];

export const V2_POST_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)'
];

export function createSqliteAdapter(sqlite) {
  const convert = (sql) => sql.replace(/\$\d+/g, '?');
  return {
    async execute(sql, params = []) {
      const q = convert(sql);
      if (params.length) {
        sqlite.prepare(q).run(...params);
      } else {
        sqlite.exec(q);
      }
    },
    async select(sql, params = []) {
      const q = convert(sql);
      return params.length ? sqlite.prepare(q).all(...params) : sqlite.prepare(q).all();
    }
  };
}

export async function runAllMigrations(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const v1Done = await db.select('SELECT version FROM schema_migrations WHERE version = $1', [1]);
  if (!v1Done.length) {
    for (const stmt of splitSqlStatements(v1Sql)) await db.execute(stmt);
    await db.execute('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [1, 'initial_schema']);
  }

  const v2Done = await db.select('SELECT version FROM schema_migrations WHERE version = $1', [2]);
  if (!v2Done.length) {
    for (const stmt of splitSqlStatements(v2Sql)) await db.execute(stmt);
    await ensureTableColumns(db, 'tasks', V2_TASK_EXTRA_COLUMNS);
    for (const stmt of V2_POST_INDEXES) await db.execute(stmt);
    await db.execute('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [2, 'm1_core']);
  }
}

export async function setupMigratedDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createSqliteAdapter(sqlite);
  await runAllMigrations(db);
  return { sqlite, db };
}
