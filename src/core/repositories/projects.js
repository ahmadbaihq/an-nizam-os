import { createId } from '../ids.js';

export const PROJECT_STATUSES = ['active', 'paused', 'done', 'archived'];

function normalizeTitle(title) {
  const clean = String(title ?? '').trim();
  if (!clean) throw new Error('Judul proyek tidak boleh kosong.');
  if (clean.length > 140) throw new Error('Judul proyek maksimal 140 karakter.');
  return clean;
}

function normalizeOptional(text, maxLen, label) {
  const clean = String(text ?? '').trim();
  if (clean.length > maxLen) throw new Error(`${label} maksimal ${maxLen} karakter.`);
  return clean || null;
}

function normalizeStatus(status) {
  const val = status || 'active';
  if (!PROJECT_STATUSES.includes(val)) throw new Error('Status proyek tidak valid.');
  return val;
}

function normalizeDate(dateStr) {
  const clean = String(dateStr ?? '').trim();
  if (!clean) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error('Format deadline harus YYYY-MM-DD.');
  }
  return clean;
}

export async function listProjects(db, { status = 'active', domainId = '', goalId = '' } = {}) {
  const conditions = [];
  const params = [];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }
  if (domainId) {
    params.push(domainId);
    conditions.push(`p.domain_id = $${params.length}`);
  }
  if (goalId) {
    params.push(goalId);
    conditions.push(`p.goal_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.select(
    `SELECT
       p.id,
       p.domain_id,
       d.name AS domain_name,
       p.goal_id,
       g.title AS goal_title,
       p.title,
       p.description,
       p.status,
       p.deadline,
       p.created_at,
       p.updated_at,
       COUNT(t.id) AS total_tasks,
       SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) AS done_tasks
     FROM projects p
     LEFT JOIN domains d ON d.id = p.domain_id
     LEFT JOIN goals g ON g.id = p.goal_id
     LEFT JOIN tasks t ON t.project_id = p.id AND t.status != 'archived'
     ${where}
     GROUP BY p.id
     ORDER BY
       CASE p.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 WHEN 'done' THEN 2 ELSE 3 END,
       CASE WHEN p.deadline IS NULL THEN 1 ELSE 0 END,
       p.deadline ASC,
       p.created_at DESC`,
    params
  );

  return rows.map((row) => ({
    ...row,
    total_tasks: Number(row.total_tasks ?? 0),
    done_tasks: Number(row.done_tasks ?? 0)
  }));
}

export async function createProject(db, payload) {
  const title = normalizeTitle(payload.title);
  const description = normalizeOptional(payload.description, 2000, 'Deskripsi');
  const status = normalizeStatus(payload.status);
  const deadline = normalizeDate(payload.deadline);
  const domainId = payload.domainId || null;
  const goalId = payload.goalId || null;
  const id = createId('prj');

  await db.execute(
    `INSERT INTO projects (id, domain_id, goal_id, title, description, status, deadline)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, domainId, goalId, title, description, status, deadline]
  );

  const created = await listProjects(db, { status: 'all' });
  return created.find((p) => p.id === id) ?? null;
}

export async function updateProject(db, id, payload) {
  const title = normalizeTitle(payload.title);
  const description = normalizeOptional(payload.description, 2000, 'Deskripsi');
  const status = normalizeStatus(payload.status);
  const deadline = normalizeDate(payload.deadline);
  const domainId = payload.domainId || null;
  const goalId = payload.goalId || null;

  await db.execute(
    `UPDATE projects
     SET domain_id = $1, goal_id = $2, title = $3, description = $4, status = $5, deadline = $6, updated_at = CURRENT_TIMESTAMP
     WHERE id = $7`,
    [domainId, goalId, title, description, status, deadline, id]
  );

  const rows = await listProjects(db, { status: 'all' });
  return rows.find((p) => p.id === id) ?? null;
}

export async function setProjectStatus(db, id, status) {
  const safeStatus = normalizeStatus(status);
  await db.execute(
    'UPDATE projects SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [safeStatus, id]
  );
}

export async function getProjectTaskCount(db, id) {
  const rows = await db.select('SELECT COUNT(*) AS cnt FROM tasks WHERE project_id = $1', [id]);
  return Number(rows[0]?.cnt ?? 0);
}

export async function deleteProject(db, id) {
  await db.execute('DELETE FROM projects WHERE id = $1', [id]);
}
