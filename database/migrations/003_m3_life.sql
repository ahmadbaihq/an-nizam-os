-- An-Nizam OS — M3 Life Management Schema (v3)
-- Adds:
--   1. goals (long-term targets; projects.goal_id added idempotently in JS runner)
--   2. finance_categories, finance_transactions, finance_budgets, finance_savings_goals
--      (integer currency amounts to avoid floating-point rounding drift)
--   3. health_logs (optional daily wellness record; no forced completion or scores)

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  domain_id TEXT REFERENCES domains(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  timeframe TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','achieved','archived')),
  target_date TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS finance_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income','expense')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(name, kind)
);

CREATE TABLE IF NOT EXISTS finance_transactions (
  id TEXT PRIMARY KEY,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('income','expense')),
  category_id TEXT REFERENCES finance_categories(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  tx_date TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS finance_budgets (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES finance_categories(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  limit_amount INTEGER NOT NULL CHECK (limit_amount > 0),
  UNIQUE(category_id, month_key)
);

CREATE TABLE IF NOT EXISTS finance_savings_goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  target_amount INTEGER NOT NULL CHECK (target_amount > 0),
  saved_amount INTEGER NOT NULL DEFAULT 0 CHECK (saved_amount >= 0),
  target_date TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','achieved','archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS health_logs (
  id TEXT PRIMARY KEY,
  log_date TEXT NOT NULL UNIQUE,
  sleep_hours REAL CHECK (sleep_hours IS NULL OR (sleep_hours >= 0 AND sleep_hours <= 24)),
  exercise_minutes INTEGER CHECK (exercise_minutes IS NULL OR exercise_minutes >= 0),
  activity_note TEXT,
  rest_note TEXT,
  condition_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_goals_domain ON goals(domain_id);
CREATE INDEX IF NOT EXISTS idx_goals_status ON goals(status);
CREATE INDEX IF NOT EXISTS idx_fin_tx_date ON finance_transactions(tx_date);
CREATE INDEX IF NOT EXISTS idx_fin_tx_category ON finance_transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_fin_budget_month ON finance_budgets(month_key);

INSERT INTO app_meta (key, value) VALUES ('schema_version', '3')
  ON CONFLICT(key) DO UPDATE SET value = '3';
