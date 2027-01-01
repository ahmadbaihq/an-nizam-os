-- An-Nizam OS — M4 Reflection Schema (v4)
-- Stores optional reflective daily, weekly, and monthly reviews.
-- Non-punitive: every text field is optional and there are no scores or streaks.

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily','weekly','monthly')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  what_went_well TEXT,
  what_pending TEXT,
  obstacles_or_changes TEXT,
  next_focus TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(period_type, period_start)
);

CREATE INDEX IF NOT EXISTS idx_reviews_period ON reviews(period_type, period_start DESC);

INSERT INTO app_meta (key, value) VALUES ('schema_version', '4')
  ON CONFLICT(key) DO UPDATE SET value = '4';
