import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ensureTableColumns } from '../../src/core/ids.js';
import { splitSqlStatements } from '../../src/core/sql-utils.js';

export const v1Sql = fs.readFileSync(path.resolve('database/migrations/001_initial_schema.sql'), 'utf8');
export const v2Sql = fs.readFileSync(path.resolve('database/migrations/002_m1_core.sql'), 'utf8');
export const v3Sql = fs.readFileSync(path.resolve('database/migrations/003_m3_life.sql'), 'utf8');
export const v4Sql = fs.readFileSync(path.resolve('database/migrations/004_m4_reviews.sql'), 'utf8');

export const V2_TASK_EXTRA_COLUMNS = [
  { name: 'project_id', definition: 'TEXT REFERENCES projects(id) ON DELETE SET NULL' },
  { name: 'next_action', definition: 'TEXT' },
  { name: 'estimated_minutes', definition: 'INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0)' },
  { name: 'blocker_note', definition: 'TEXT' }
];

export const V2_POST_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)'
];

export const V3_PROJECT_EXTRA_COLUMNS = [
  { name: 'goal_id', definition: 'TEXT REFERENCES goals(id) ON DELETE SET NULL' }
];

export const V3_POST_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_projects_goal ON projects(goal_id)'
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

  const steps = [
    { version: 1, name: 'initial_schema', sql: v1Sql, extra: null, post: [] },
    { version: 2, name: 'm1_core', sql: v2Sql, extra: { table: 'tasks', columns: V2_TASK_EXTRA_COLUMNS }, post: V2_POST_INDEXES },
    { version: 3, name: 'm3_life', sql: v3Sql, extra: { table: 'projects', columns: V3_PROJECT_EXTRA_COLUMNS }, post: V3_POST_INDEXES },
    { version: 4, name: 'm4_reviews', sql: v4Sql, extra: null, post: [] }
  ];

  for (const step of steps) {
    const done = await db.select('SELECT version FROM schema_migrations WHERE version = $1', [step.version]);
    if (done.length) continue;
    for (const stmt of splitSqlStatements(step.sql)) await db.execute(stmt);
    if (step.extra) await ensureTableColumns(db, step.extra.table, step.extra.columns);
    for (const stmt of step.post) await db.execute(stmt);
    await db.execute('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [step.version, step.name]);
  }
}

export async function setupMigratedDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createSqliteAdapter(sqlite);
  await runAllMigrations(db);
  return { sqlite, db };
}
