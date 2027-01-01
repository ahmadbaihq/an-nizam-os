import initialSchemaSql from '../../database/migrations/001_initial_schema.sql?raw';
import m1CoreSql from '../../database/migrations/002_m1_core.sql?raw';
import m3LifeSql from '../../database/migrations/003_m3_life.sql?raw';
import m4ReviewsSql from '../../database/migrations/004_m4_reviews.sql?raw';
import { ensureTableColumns } from './ids.js';
import { LATEST_SCHEMA_VERSION } from './schema-version.js';
import { splitSqlStatements } from './sql-utils.js';

export { LATEST_SCHEMA_VERSION };

export const V2_TASK_EXTRA_COLUMNS = [
  { name: 'project_id', definition: 'TEXT REFERENCES projects(id) ON DELETE SET NULL' },
  { name: 'next_action', definition: 'TEXT' },
  { name: 'estimated_minutes', definition: 'INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0)' },
  { name: 'blocker_note', definition: 'TEXT' }
];

export const V2_POST_COLUMN_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)'
];

export const V3_PROJECT_EXTRA_COLUMNS = [
  { name: 'goal_id', definition: 'TEXT REFERENCES goals(id) ON DELETE SET NULL' }
];

export const V3_POST_COLUMN_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_projects_goal ON projects(goal_id)'
];

export function buildMigrations(sqlV1, sqlV2, sqlV3, sqlV4) {
  return [
    { version: 1, name: 'initial_schema', statements: splitSqlStatements(sqlV1) },
    {
      version: 2,
      name: 'm1_core',
      statements: splitSqlStatements(sqlV2),
      extraColumns: [{ table: 'tasks', columns: V2_TASK_EXTRA_COLUMNS }],
      postStatements: V2_POST_COLUMN_INDEXES
    },
    {
      version: 3,
      name: 'm3_life',
      statements: splitSqlStatements(sqlV3),
      extraColumns: [{ table: 'projects', columns: V3_PROJECT_EXTRA_COLUMNS }],
      postStatements: V3_POST_COLUMN_INDEXES
    },
    {
      version: 4,
      name: 'm4_reviews',
      statements: splitSqlStatements(sqlV4)
    }
  ];
}

export const migrations = buildMigrations(initialSchemaSql, m1CoreSql, m3LifeSql, m4ReviewsSql);

/**
 * Applies versioned migrations using idempotent SQL statements.
 *
 * NOTE: `@tauri-apps/plugin-sql` uses a connection pool, so JS-side multi-statement
 * BEGIN/COMMIT transactions are not guaranteed to run on a single connection.
 * Moving migrations + PRAGMAs to Rust (`tauri_plugin_sql::Builder::add_migrations`)
 * is planned for M6 stabilization.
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

    if (migration.extraColumns) {
      for (const spec of migration.extraColumns) {
        await ensureTableColumns(db, spec.table, spec.columns);
      }
    }

    if (migration.postStatements) {
      for (const statement of migration.postStatements) {
        await db.execute(statement);
      }
    }

    await db.execute(
      'INSERT INTO schema_migrations (version, name) VALUES ($1, $2)',
      [migration.version, migration.name]
    );
  }
}
