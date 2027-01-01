import { formatIsoDate, getWeekDates, parseIsoDate } from '../calendar-utils.js';
import { createId } from '../ids.js';

export const REVIEW_PERIODS = ['daily', 'weekly', 'monthly'];

function normalizeDate(dateStr) {
  const clean = String(dateStr ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) throw new Error('Format tanggal harus YYYY-MM-DD.');
  return clean;
}

function normalizeOptional(text, maxLen = 4000) {
  const clean = String(text ?? '').trim();
  if (clean.length > maxLen) throw new Error(`Catatan refleksi maksimal ${maxLen} karakter.`);
  return clean || null;
}

export function getPeriodRange(periodType, anchorIsoDate) {
  const anchor = normalizeDate(anchorIsoDate);
  if (!REVIEW_PERIODS.includes(periodType)) throw new Error('Periode review tidak valid.');

  if (periodType === 'daily') {
    return { start: anchor, end: anchor };
  }
  if (periodType === 'weekly') {
    const week = getWeekDates(anchor);
    return { start: week[0], end: week[6] };
  }
  const dt = parseIsoDate(anchor);
  const first = new Date(dt.getFullYear(), dt.getMonth(), 1);
  const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0);
  return { start: formatIsoDate(first), end: formatIsoDate(last) };
}

export async function getReview(db, periodType, anchorIsoDate) {
  const { start } = getPeriodRange(periodType, anchorIsoDate);
  const rows = await db.select(
    `SELECT id, period_type, period_start, period_end,
            what_went_well, what_pending, obstacles_or_changes, next_focus,
            created_at, updated_at
     FROM reviews
     WHERE period_type = $1 AND period_start = $2`,
    [periodType, start]
  );
  return rows[0] ?? null;
}

export async function saveReview(db, payload) {
  const { start, end } = getPeriodRange(payload.periodType, payload.anchorDate);
  const whatWentWell = normalizeOptional(payload.whatWentWell);
  const whatPending = normalizeOptional(payload.whatPending);
  const obstaclesOrChanges = normalizeOptional(payload.obstaclesOrChanges);
  const nextFocus = normalizeOptional(payload.nextFocus);
  const id = createId('rev');

  await db.execute(
    `INSERT INTO reviews (
       id, period_type, period_start, period_end,
       what_went_well, what_pending, obstacles_or_changes, next_focus
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT(period_type, period_start) DO UPDATE SET
       period_end = excluded.period_end,
       what_went_well = excluded.what_went_well,
       what_pending = excluded.what_pending,
       obstacles_or_changes = excluded.obstacles_or_changes,
       next_focus = excluded.next_focus,
       updated_at = CURRENT_TIMESTAMP`,
    [id, payload.periodType, start, end, whatWentWell, whatPending, obstaclesOrChanges, nextFocus]
  );

  return getReview(db, payload.periodType, start);
}

export async function listReviews(db, { periodType = '', limit = 30 } = {}) {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit) || 30)));
  if (periodType && REVIEW_PERIODS.includes(periodType)) {
    return db.select(
      `SELECT id, period_type, period_start, period_end,
              what_went_well, what_pending, obstacles_or_changes, next_focus, updated_at
       FROM reviews
       WHERE period_type = $1
       ORDER BY period_start DESC
       LIMIT $2`,
      [periodType, safeLimit]
    );
  }
  return db.select(
    `SELECT id, period_type, period_start, period_end,
            what_went_well, what_pending, obstacles_or_changes, next_focus, updated_at
     FROM reviews
     ORDER BY period_start DESC
     LIMIT $1`,
    [safeLimit]
  );
}

export async function deleteReview(db, id) {
  await db.execute('DELETE FROM reviews WHERE id = $1', [id]);
}

/**
 * Generates a calm, factual snapshot for [startIso, endIso] to aid reflection.
 * Intentionally avoids scores, rankings, streaks, or punitive labels.
 */
export async function getPeriodSnapshot(db, startIso, endIso) {
  const start = normalizeDate(startIso);
  const end = normalizeDate(endIso);

  const tasksDoneRows = await db.select(
    `SELECT COUNT(*) AS cnt FROM tasks
     WHERE status = 'done' AND completed_at IS NOT NULL
       AND substr(completed_at, 1, 10) >= $1 AND substr(completed_at, 1, 10) <= $2`,
    [start, end]
  );
  const tasksOpenRows = await db.select(
    "SELECT COUNT(*) AS cnt FROM tasks WHERE status NOT IN ('done', 'archived')"
  );
  const schRows = await db.select(
    'SELECT COUNT(*) AS cnt FROM activity_schedules WHERE scheduled_date >= $1 AND scheduled_date <= $2',
    [start, end]
  );
  const logRows = await db.select(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN is_spontaneous = 1 THEN 1 ELSE 0 END) AS spontaneous,
       COALESCE(SUM(COALESCE(actual_minutes, 0)), 0) AS total_minutes
     FROM activity_logs
     WHERE log_date >= $1 AND log_date <= $2`,
    [start, end]
  );
  const finRows = await db.select(
    `SELECT
       COALESCE(SUM(CASE WHEN tx_type = 'income' THEN amount ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN tx_type = 'expense' THEN amount ELSE 0 END), 0) AS expense
     FROM finance_transactions
     WHERE tx_date >= $1 AND tx_date <= $2`,
    [start, end]
  );
  const domains = await db.select(
    'SELECT id, name FROM domains WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
  );
  const domainLogs = await db.select(
    `SELECT domain_id, COUNT(*) AS cnt FROM activity_logs
     WHERE domain_id IS NOT NULL AND log_date >= $1 AND log_date <= $2
     GROUP BY domain_id`,
    [start, end]
  );
  const domainTasks = await db.select(
    `SELECT domain_id, COUNT(*) AS cnt FROM tasks
     WHERE domain_id IS NOT NULL AND status = 'done' AND completed_at IS NOT NULL
       AND substr(completed_at, 1, 10) >= $1 AND substr(completed_at, 1, 10) <= $2
     GROUP BY domain_id`,
    [start, end]
  );

  const logMap = new Map(domainLogs.map((r) => [r.domain_id, Number(r.cnt)]));
  const taskMap = new Map(domainTasks.map((r) => [r.domain_id, Number(r.cnt)]));
  const domainSummary = domains.map((d) => ({
    id: d.id,
    name: d.name,
    actualActivities: logMap.get(d.id) ?? 0,
    tasksDone: taskMap.get(d.id) ?? 0
  }));

  const income = Number(finRows[0]?.income ?? 0);
  const expense = Number(finRows[0]?.expense ?? 0);

  return {
    start,
    end,
    tasksDone: Number(tasksDoneRows[0]?.cnt ?? 0),
    tasksOpen: Number(tasksOpenRows[0]?.cnt ?? 0),
    schedulesPlanned: Number(schRows[0]?.cnt ?? 0),
    logsActual: Number(logRows[0]?.total ?? 0),
    spontaneousLogs: Number(logRows[0]?.spontaneous ?? 0),
    actualMinutes: Number(logRows[0]?.total_minutes ?? 0),
    income,
    expense,
    net: income - expense,
    domainSummary
  };
}
