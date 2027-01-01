import { createId } from '../ids.js';

function normalizeDate(dateStr) {
  const clean = String(dateStr ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error('Format tanggal harus YYYY-MM-DD.');
  }
  return clean;
}

function normalizeSleep(val) {
  if (val === '' || val === null || val === undefined) return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > 24) {
    throw new Error('Durasi tidur harus antara 0 sampai 24 jam.');
  }
  return Math.round(num * 10) / 10;
}

function normalizeMinutes(val) {
  if (val === '' || val === null || val === undefined) return null;
  const num = Number(val);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    throw new Error('Durasi olahraga harus bilangan bulat ≥ 0 menit.');
  }
  return num;
}

function normalizeOptional(text, maxLen = 1000) {
  const clean = String(text ?? '').trim();
  if (clean.length > maxLen) throw new Error(`Catatan maksimal ${maxLen} karakter.`);
  return clean || null;
}

export async function getHealthLog(db, logDate) {
  const date = normalizeDate(logDate);
  const rows = await db.select(
    `SELECT id, log_date, sleep_hours, exercise_minutes, activity_note, rest_note, condition_note, updated_at
     FROM health_logs WHERE log_date = $1`,
    [date]
  );
  return rows[0] ?? null;
}

export async function saveHealthLog(db, payload) {
  const logDate = normalizeDate(payload.logDate);
  const sleepHours = normalizeSleep(payload.sleepHours);
  const exerciseMinutes = normalizeMinutes(payload.exerciseMinutes);
  const activityNote = normalizeOptional(payload.activityNote, 1000);
  const restNote = normalizeOptional(payload.restNote, 1000);
  const conditionNote = normalizeOptional(payload.conditionNote, 1000);
  const id = createId('hlth');

  await db.execute(
    `INSERT INTO health_logs (id, log_date, sleep_hours, exercise_minutes, activity_note, rest_note, condition_note)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT(log_date) DO UPDATE SET
       sleep_hours = excluded.sleep_hours,
       exercise_minutes = excluded.exercise_minutes,
       activity_note = excluded.activity_note,
       rest_note = excluded.rest_note,
       condition_note = excluded.condition_note,
       updated_at = CURRENT_TIMESTAMP`,
    [id, logDate, sleepHours, exerciseMinutes, activityNote, restNote, conditionNote]
  );
  return getHealthLog(db, logDate);
}

export async function listHealthLogs(db, { limit = 30 } = {}) {
  const safeLimit = Math.max(1, Math.min(365, Math.floor(Number(limit) || 30)));
  return db.select(
    `SELECT id, log_date, sleep_hours, exercise_minutes, activity_note, rest_note, condition_note, updated_at
     FROM health_logs
     ORDER BY log_date DESC
     LIMIT $1`,
    [safeLimit]
  );
}

export async function deleteHealthLog(db, logDate) {
  const date = normalizeDate(logDate);
  await db.execute('DELETE FROM health_logs WHERE log_date = $1', [date]);
}
