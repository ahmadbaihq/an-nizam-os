-- An-Nizam OS — Initial Schema (M0 Foundation)
-- Single source of truth: loaded directly by Vite (?raw) in src/core/migrations.js
-- and tested by tests/migrations.test.mjs.
-- PRAGMA statements (foreign_keys, journal_mode, busy_timeout) are applied
-- on connection setup in src/core/database.js, not inside migration DDL.

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Six initial life domains. Users can add, rename, hide (is_active = 0),
-- reorder (sort_order), or delete any domain.
CREATE TABLE IF NOT EXISTS domains (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'inbox' CHECK (status IN ('inbox','next','today','in_progress','done','archived')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  due_date TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS inbox_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT,
  processed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS daily_notes (
  id TEXT PRIMARY KEY,
  note_date TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS task_logs (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_domains_active_sort ON domains(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_domain ON tasks(domain_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);

INSERT OR IGNORE INTO domains (id, slug, name, sort_order) VALUES
  ('dom-spiritual', 'spiritual', 'Spiritual', 1),
  ('dom-akademik', 'akademik', 'Akademik', 2),
  ('dom-skill', 'skill', 'Skill', 3),
  ('dom-finansial', 'finansial', 'Finansial', 4),
  ('dom-kesehatan', 'kesehatan', 'Kesehatan', 5),
  ('dom-sosial', 'sosial', 'Sosial', 6);

INSERT OR IGNORE INTO app_meta (key, value) VALUES
  ('schema_version', '1'),
  ('app_name', 'An-Nizam OS'),
  ('storage_mode', 'single-device-offline');
