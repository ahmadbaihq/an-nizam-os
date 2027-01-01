import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { splitSqlStatements } from '../src/core/sql-utils.js';
import { createSqliteAdapter, runAllMigrations, v1Sql } from './helpers/sqlite-test-db.mjs';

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

test('v1 upgrades cleanly to v2 preserving existing M0 records and stays idempotent', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createSqliteAdapter(sqlite);

  // First install v1 only and insert real M0 rows
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  for (const stmt of splitSqlStatements(v1Sql)) await db.execute(stmt);
  await db.execute('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [1, 'initial_schema']);
  await db.execute('INSERT INTO tasks (id, domain_id, title) VALUES ($1, $2, $3)', ['t-existing', 'dom-skill', 'Tugas M0']);

  // Upgrade to v2 and re-run to verify idempotency
  await runAllMigrations(db);
  await runAllMigrations(db);

  const migs = await db.select('SELECT version, name FROM schema_migrations ORDER BY version');
  assert.deepEqual(
    migs.map((m) => ({ version: m.version, name: m.name })),
    [
      { version: 1, name: 'initial_schema' },
      { version: 2, name: 'm1_core' },
      { version: 3, name: 'm3_life' },
      { version: 4, name: 'm4_reviews' }
    ]
  );

  const metaVer = await db.select("SELECT value FROM app_meta WHERE key = 'schema_version'");
  assert.equal(metaVer[0].value, '4');

  const task = await db.select(
    'SELECT id, title, project_id, next_action, estimated_minutes, blocker_note FROM tasks WHERE id = $1',
    ['t-existing']
  );
  assert.equal(task[0].title, 'Tugas M0');
  assert.equal(task[0].project_id, null);

  sqlite.close();
});

test('3-layer activity model keeps template, schedule, and actual log strictly separate', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createSqliteAdapter(sqlite);
  await runAllMigrations(db);

  await db.execute(
    'INSERT INTO activity_templates (id, domain_id, title, estimated_minutes) VALUES ($1, $2, $3, $4)',
    ['tpl-1', 'dom-skill', 'Belajar programming', 60]
  );
  await db.execute(
    'INSERT INTO activity_schedules (id, template_id, domain_id, title, scheduled_date, start_time, planned_minutes) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    ['sch-1', 'tpl-1', 'dom-skill', 'Belajar programming', '2027-01-04', '19:00', 90]
  );
  // Actual execution differs from planned time and does NOT alter schedule or template
  await db.execute(
    'INSERT INTO activity_logs (id, schedule_id, template_id, domain_id, title, log_date, actual_start, actual_end, actual_minutes, is_spontaneous, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
    ['log-1', 'sch-1', 'tpl-1', 'dom-skill', 'Belajar programming', '2027-01-04', '19:15', '20:00', 45, 0, 'JS dasar']
  );
  // Spontaneous activity without schedule or template
  await db.execute(
    'INSERT INTO activity_logs (id, title, log_date, actual_minutes, is_spontaneous) VALUES ($1, $2, $3, $4, $5)',
    ['log-2', 'Bantu teman kamar', '2027-01-04', 25, 1]
  );

  const tpl = await db.select('SELECT estimated_minutes FROM activity_templates WHERE id = $1', ['tpl-1']);
  const sch = await db.select('SELECT start_time, planned_minutes FROM activity_schedules WHERE id = $1', ['sch-1']);
  const logs = await db.select('SELECT id, schedule_id, actual_start, actual_minutes, is_spontaneous FROM activity_logs ORDER BY id');

  assert.equal(tpl[0].estimated_minutes, 60);
  assert.equal(sch[0].start_time, '19:00');
  assert.equal(sch[0].planned_minutes, 90);
  assert.equal(logs[0].actual_start, '19:15');
  assert.equal(logs[0].actual_minutes, 45);
  assert.equal(logs[1].schedule_id, null);
  assert.equal(logs[1].is_spontaneous, 1);

  sqlite.close();
});

test('projects FK ON DELETE SET NULL and v2 CHECK constraints work', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createSqliteAdapter(sqlite);
  await runAllMigrations(db);

  await db.execute('INSERT INTO projects (id, domain_id, title) VALUES ($1, $2, $3)', ['prj-1', 'dom-skill', 'An-Nizam OS']);
  await db.execute('INSERT INTO tasks (id, project_id, title, estimated_minutes) VALUES ($1, $2, $3, $4)', ['t-1', 'prj-1', 'Rancang M1', 30]);
  await db.execute('DELETE FROM projects WHERE id = $1', ['prj-1']);

  const task = await db.select('SELECT project_id FROM tasks WHERE id = $1', ['t-1']);
  assert.equal(task[0].project_id, null);

  assert.throws(() => {
    sqlite.prepare('INSERT INTO projects (id, title, status) VALUES (?, ?, ?)').run('p-bad', 'Bad', 'unknown');
  });
  assert.throws(() => {
    sqlite.prepare('INSERT INTO activity_schedules (id, title, scheduled_date, recurrence) VALUES (?, ?, ?, ?)').run('s-bad', 'Bad', '2027-01-01', 'yearly');
  });
  assert.throws(() => {
    sqlite.prepare('INSERT INTO activity_logs (id, title, log_date, actual_minutes) VALUES (?, ?, ?, ?)').run('l-bad', 'Bad', '2027-01-01', -5);
  });
  assert.throws(() => {
    sqlite.prepare('INSERT INTO tasks (id, title, estimated_minutes) VALUES (?, ?, ?)').run('t-bad', 'Bad', -1);
  });

  sqlite.close();
});

test('domains and M0 constraints reject invalid rows', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = createSqliteAdapter(sqlite);
  await runAllMigrations(db);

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
