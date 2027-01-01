-- An-Nizam OS — M1 Core Schema (v2)
-- Adds projects and strictly separated 3-layer activity tables:
--   1. activity_templates (what is usually done)
--   2. activity_schedules (planned time slots)
--   3. activity_logs      (actual & spontaneous execution; never overwrites plans)
-- Extra columns on `tasks` (project_id, next_action, estimated_minutes, blocker_note)
-- are added idempotently via PRAGMA table_info in src/core/migrations.js because
-- SQLite ALTER TABLE ADD COLUMN does not support IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','done','archived')),
  deadline TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activity_templates (
  id TEXT PRIMARY KEY,
  domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activity_schedules (
  id TEXT PRIMARY KEY,
  template_id TEXT REFERENCES activity_templates(id) ON DELETE SET NULL,
  domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  scheduled_date TEXT NOT NULL,
  start_time TEXT,
  planned_minutes INTEGER CHECK (planned_minutes IS NULL OR planned_minutes >= 0),
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none','daily','weekly')),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','running','done','postponed','cancelled')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  schedule_id TEXT REFERENCES activity_schedules(id) ON DELETE SET NULL,
  template_id TEXT REFERENCES activity_templates(id) ON DELETE SET NULL,
  domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  log_date TEXT NOT NULL,
  actual_start TEXT,
  actual_end TEXT,
  actual_minutes INTEGER CHECK (actual_minutes IS NULL OR actual_minutes >= 0),
  is_spontaneous INTEGER NOT NULL DEFAULT 0 CHECK (is_spontaneous IN (0, 1)),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_projects_domain ON projects(domain_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_templates_domain ON activity_templates(domain_id);
CREATE INDEX IF NOT EXISTS idx_schedules_date ON activity_schedules(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_schedules_status ON activity_schedules(status);
CREATE INDEX IF NOT EXISTS idx_schedules_domain ON activity_schedules(domain_id);
CREATE INDEX IF NOT EXISTS idx_logs_date ON activity_logs(log_date);
CREATE INDEX IF NOT EXISTS idx_logs_schedule ON activity_logs(schedule_id);
CREATE INDEX IF NOT EXISTS idx_logs_domain ON activity_logs(domain_id);

INSERT INTO app_meta (key, value) VALUES ('schema_version', '2')
  ON CONFLICT(key) DO UPDATE SET value = '2';
