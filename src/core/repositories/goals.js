import { createId } from '../ids.js';

export const GOAL_STATUSES = ['active', 'paused', 'achieved', 'archived'];

function normalizeTitle(title) {
  const clean = String(title ?? '').trim();
  if (!clean) throw new Error('Judul target tidak boleh kosong.');
  if (clean.length > 160) throw new Error('Judul target maksimal 160 karakter.');
  return clean;
}

function normalizeOptional(text, maxLen, label) {
  const clean = String(text ?? '').trim();
  if (clean.length > maxLen) throw new Error(`${label} maksimal ${maxLen} karakter.`);
  return clean || null;
}

function normalizeStatus(status) {
  const val = status || 'active';
  if (!GOAL_STATUSES.includes(val)) throw new Error('Status target tidak valid.');
  return val;
}

function normalizeDate(dateStr) {
  const clean = String(dateStr ?? '').trim();
  if (!clean) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) throw new Error('Format tanggal target harus YYYY-MM-DD.');
  return clean;
}

export async function listGoals(db, { status = 'active', domainId = '' } = {}) {
  const conditions = [];
  const params = [];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`g.status = $${params.length}`);
  }
  if (domainId) {
    params.push(domainId);
    conditions.push(`g.domain_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.select(
    `SELECT
       g.id, g.domain_id, d.name AS domain_name, g.title, g.description,
       g.timeframe, g.status, g.target_date, g.created_at, g.updated_at,
       (SELECT COUNT(*) FROM projects p WHERE p.goal_id = g.id AND p.status != 'archived') AS project_count,
       (SELECT COUNT(*) FROM tasks t
          INNER JOIN projects p ON p.id = t.project_id
          WHERE p.goal_id = g.id AND t.status != 'archived') AS task_total,
       (SELECT COUNT(*) FROM tasks t
          INNER JOIN projects p ON p.id = t.project_id
          WHERE p.goal_id = g.id AND t.status = 'done') AS task_done
     FROM goals g
     LEFT JOIN domains d ON d.id = g.domain_id
     ${where}
     ORDER BY
       CASE g.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 WHEN 'achieved' THEN 2 ELSE 3 END,
       CASE WHEN g.target_date IS NULL THEN 1 ELSE 0 END,
       g.target_date ASC,
       g.created_at DESC`,
    params
  );

  return rows.map((r) => ({
    ...r,
    project_count: Number(r.project_count ?? 0),
    task_total: Number(r.task_total ?? 0),
    task_done: Number(r.task_done ?? 0)
  }));
}

export async function createGoal(db, payload) {
  const title = normalizeTitle(payload.title);
  const description = normalizeOptional(payload.description, 2000, 'Deskripsi');
  const timeframe = normalizeOptional(payload.timeframe, 80, 'Rentang waktu');
  const status = normalizeStatus(payload.status);
  const targetDate = normalizeDate(payload.targetDate);
  const domainId = payload.domainId || null;
  const id = createId('goal');

  await db.execute(
    `INSERT INTO goals (id, domain_id, title, description, timeframe, status, target_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, domainId, title, description, timeframe, status, targetDate]
  );
  const all = await listGoals(db, { status: 'all' });
  return all.find((g) => g.id === id) ?? null;
}

export async function updateGoal(db, id, payload) {
  const title = normalizeTitle(payload.title);
  const description = normalizeOptional(payload.description, 2000, 'Deskripsi');
  const timeframe = normalizeOptional(payload.timeframe, 80, 'Rentang waktu');
  const status = normalizeStatus(payload.status);
  const targetDate = normalizeDate(payload.targetDate);
  const domainId = payload.domainId || null;

  await db.execute(
    `UPDATE goals
     SET domain_id = $1, title = $2, description = $3, timeframe = $4,
         status = $5, target_date = $6, updated_at = CURRENT_TIMESTAMP
     WHERE id = $7`,
    [domainId, title, description, timeframe, status, targetDate, id]
  );
  const all = await listGoals(db, { status: 'all' });
  return all.find((g) => g.id === id) ?? null;
}

export async function setGoalStatus(db, id, status) {
  const safe = normalizeStatus(status);
  await db.execute('UPDATE goals SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [safe, id]);
}

export async function deleteGoal(db, id) {
  await db.execute('DELETE FROM goals WHERE id = $1', [id]);
}
