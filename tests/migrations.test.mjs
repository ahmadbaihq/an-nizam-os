import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { splitSqlStatements } from '../src/core/sql-utils.js';

const schemaPath = path.resolve('database/migrations/001_initial_schema.sql');
const initialSql = fs.readFileSync(schemaPath, 'utf8');

function createMockDbAdapter(sqlite) {
  const toNamedOrPositional = (sql, params = []) => {
    const converted = sql.replace(/\$\d+/g, '?');
    return { converted, params };
  };

  return {
    async execute(sql, params = []) {
      const { converted } = toNamedOrPositional(sql, params);
      if (params.length) {
        sqlite.prepare(converted).run(...params);
      } else {
        sqlite.exec(converted);
      }
    },
    async select(sql, params = []) {
      const { converted } = toNamedOrPositional(sql, params);
      return params.length
        ? sqlite.prepare(converted).all(...params)
        : sqlite.prepare(converted).all();
    }
  };
}

async function applyMigrationLikeApp(db, sql) {
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const applied = await db.select('SELECT version FROM schema_migrations WHERE version = $1', [1]);
  if (applied.length) return;

  for (const statement of splitSqlStatements(sql)) {
    await db.execute(statement);
  }
  await db.execute('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [1, 'initial_schema']);
}

test('splitSqlStatements handles comments, quotes, and embedded semicolons', () => {
  const sample = `
    -- leading comment; ignored
    CREATE TABLE t (id TEXT PRIMARY KEY, label TEXT);
    INSERT INTO t VALUES ('a', 'semi;colon ''quoted'''); -- trailing comment
  `;
  const parts = splitSqlStatements(sample);
  assert.equal(parts.length, 2);
  assert.match(parts[0], /^CREATE TABLE t/);
  assert.match(parts[1], /'semi;colon ''quoted'''/);
});

test('001_initial_schema applies cleanly and is idempotent', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createMockDbAdapter(sqlite);

  await applyMigrationLikeApp(db, initialSql);
  await applyMigrationLikeApp(db, initialSql);

  const migrations = await db.select('SELECT version, name FROM schema_migrations');
  assert.equal(migrations.length, 1);
  assert.equal(migrations[0].version, 1);
  assert.equal(migrations[0].name, 'initial_schema');

  const domains = await db.select('SELECT slug, name, is_active, sort_order FROM domains ORDER BY sort_order');
  assert.equal(domains.length, 6);
  assert.deepEqual(
    domains.map((d) => d.slug),
    ['spiritual', 'akademik', 'skill', 'finansial', 'kesehatan', 'sosial']
  );
  assert.ok(domains.every((d) => d.is_active === 1));

  const meta = await db.select('SELECT key, value FROM app_meta ORDER BY key');
  assert.deepEqual(
    Object.fromEntries(meta.map((row) => [row.key, row.value])),
    {
      app_name: 'An-Nizam OS',
      schema_version: '1',
      storage_mode: 'single-device-offline'
    }
  );

  sqlite.close();
});

test('domains support add, rename, hide, reorder, and delete with FK SET NULL', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createMockDbAdapter(sqlite);
  await applyMigrationLikeApp(db, initialSql);

  await db.execute(
    'INSERT INTO domains (id, slug, name, sort_order) VALUES ($1, $2, $3, $4)',
    ['dom-kreatif', 'kreatif', 'Kreatif', 7]
  );
  await db.execute(
    'UPDATE domains SET name = $1, is_active = $2, sort_order = $3 WHERE id = $4',
    ['Karya & Kreatif', 0, 1, 'dom-kreatif']
  );
  await db.execute(
    'INSERT INTO tasks (id, domain_id, title) VALUES ($1, $2, $3)',
    ['task-1', 'dom-kreatif', 'Tulis catatan desain']
  );
  await db.execute(
    'INSERT INTO task_logs (id, task_id, action) VALUES ($1, $2, $3)',
    ['log-1', 'task-1', 'created']
  );

  const updated = await db.select('SELECT name, is_active, sort_order FROM domains WHERE id = $1', ['dom-kreatif']);
  assert.deepEqual({ ...updated[0] }, { name: 'Karya & Kreatif', is_active: 0, sort_order: 1 });

  await db.execute('DELETE FROM domains WHERE id = $1', ['dom-kreatif']);
  const orphanTask = await db.select('SELECT domain_id FROM tasks WHERE id = $1', ['task-1']);
  assert.equal(orphanTask[0].domain_id, null);

  await db.execute('DELETE FROM tasks WHERE id = $1', ['task-1']);
  const logs = await db.select('SELECT id FROM task_logs WHERE task_id = $1', ['task-1']);
  assert.equal(logs.length, 0);

  sqlite.close();
});

test('CHECK and UNIQUE constraints reject invalid rows', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createMockDbAdapter(sqlite);
  await applyMigrationLikeApp(db, initialSql);

  assert.throws(() => {
    sqlite.prepare('INSERT INTO tasks (id, title, status) VALUES (?, ?, ?)').run('t-bad', 'Bad', 'invalid_status');
  });
  assert.throws(() => {
    sqlite.prepare('INSERT INTO tasks (id, title, priority) VALUES (?, ?, ?)').run('t-bad2', 'Bad', 'urgent');
  });
  assert.throws(() => {
    sqlite.prepare('INSERT INTO domains (id, slug, name, is_active) VALUES (?, ?, ?, ?)').run('d-bad', 'bad', 'Bad', 2);
  });

  sqlite.prepare('INSERT INTO daily_notes (id, note_date, content) VALUES (?, ?, ?)').run('n1', '2027-01-01', 'Catatan');
  assert.throws(() => {
    sqlite.prepare('INSERT INTO daily_notes (id, note_date, content) VALUES (?, ?, ?)').run('n2', '2027-01-01', 'Duplikat');
  });

  sqlite.close();
});
