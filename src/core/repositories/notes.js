import { createId } from '../ids.js';

function normalizeDate(dateStr) {
  const clean = String(dateStr ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error('Format tanggal catatan harus YYYY-MM-DD.');
  }
  return clean;
}

export async function getDailyNote(db, noteDate) {
  const date = normalizeDate(noteDate);
  const rows = await db.select(
    'SELECT id, note_date, content, created_at, updated_at FROM daily_notes WHERE note_date = $1',
    [date]
  );
  return rows[0] ?? null;
}

export async function saveDailyNote(db, noteDate, content) {
  const date = normalizeDate(noteDate);
  const body = String(content ?? '');
  if (body.length > 20000) {
    throw new Error('Catatan maksimal 20.000 karakter.');
  }
  const id = createId('note');

  await db.execute(
    `INSERT INTO daily_notes (id, note_date, content)
     VALUES ($1, $2, $3)
     ON CONFLICT(note_date) DO UPDATE SET
       content = excluded.content,
       updated_at = CURRENT_TIMESTAMP`,
    [id, date, body]
  );

  return getDailyNote(db, date);
}

export async function listDailyNotes(db, { limit = 60 } = {}) {
  const safeLimit = Math.max(1, Math.min(365, Math.floor(Number(limit) || 60)));
  return db.select(
    `SELECT id, note_date, content, created_at, updated_at
     FROM daily_notes
     WHERE TRIM(content) != ''
     ORDER BY note_date DESC
     LIMIT $1`,
    [safeLimit]
  );
}

export async function deleteDailyNote(db, noteDate) {
  const date = normalizeDate(noteDate);
  await db.execute('DELETE FROM daily_notes WHERE note_date = $1', [date]);
}
