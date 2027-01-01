import { createId } from '../ids.js';

export const TASK_STATUSES = ['inbox', 'next', 'today', 'in_progress', 'done', 'archived'];
export const TASK_PRIORITIES = ['low', 'normal', 'high'];

function normalizeTitle(title) {
  const clean = String(title ?? '').trim();
  if (!clean) throw new Error('Judul tugas tidak boleh kosong.');
  if (clean.length > 160) throw new Error('Judul tugas maksimal 160 karakter.');
  return clean;
}

function normalizeOptional(text, maxLen, label) {
  const clean = String(text ?? '').trim();
  if (clean.length > maxLen) throw new Error(`${label} maksimal ${maxLen} karakter.`);
  return clean || null;
}

function normalizeStatus(status) {
  const val = status || 'next';
  if (!TASK_STATUSES.includes(val)) throw new Error('Status tugas tidak valid.');
  return val;
}

function normalizePriority(priority) {
  const val = priority || 'normal';
  if (!TASK_PRIORITIES.includes(val)) throw new Error('Prioritas tugas tidak valid.');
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

function normalizeMinutes(val) {
  if (val === '' || val === null || val === undefined) return null;
  const num = Number(val);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    throw new Error('Estimasi waktu harus bilangan bulat ≥ 0 menit.');
  }
  return num;
}

export async function listTasks(db, { status = 'active', domainId = '', projectId = '' } = {}) {
  const conditions = [];
  const params = [];

  if (status === 'active') {
    conditions.push("t.status NOT IN ('done', 'archived')");
  } else if (status && status !== 'all') {
    params.push(status);
    conditions.push(`t.status = $${params.length}`);
  }

  if (domainId) {
    params.push(domainId);
    conditions.push(`t.domain_id = $${params.length}`);
  }

  if (projectId) {
    params.push(projectId);
    conditions.push(`t.project_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.select(
    `SELECT
       t.id,
       t.domain_id,
       d.name AS domain_name,
       t.project_id,
       p.title AS project_title,
       t.title,
       t.description,
       t.status,
       t.priority,
       t.due_date,
       t.next_action,
       t.estimated_minutes,
       t.blocker_note,
       t.created_at,
       t.updated_at,
       t.completed_at
     FROM tasks t
     LEFT JOIN domains d ON d.id = t.domain_id
     LEFT JOIN projects p ON p.id = t.project_id
     ${where}
     ORDER BY
       CASE t.status
         WHEN 'today' THEN 0
         WHEN 'in_progress' THEN 1
         WHEN 'next' THEN 2
         WHEN 'inbox' THEN 3
         WHEN 'done' THEN 4
         ELSE 5
       END,
       CASE t.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
       CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END,
       t.due_date ASC,
       t.created_at DESC`,
    params
  );
}

export async function createTask(db, payload) {
  const title = normalizeTitle(payload.title);
  const description = normalizeOptional(payload.description, 2000, 'Deskripsi');
  const status = normalizeStatus(payload.status);
  const priority = normalizePriority(payload.priority);
  const dueDate = normalizeDate(payload.dueDate);
  const nextAction = normalizeOptional(payload.nextAction, 240, 'Langkah berikutnya');
  const estimatedMinutes = normalizeMinutes(payload.estimatedMinutes);
  const blockerNote = normalizeOptional(payload.blockerNote, 500, 'Catatan hambatan');
  const domainId = payload.domainId || null;
  const projectId = payload.projectId || null;
  const id = createId('task');
  const completedAt = status === 'done' ? new Date().toISOString() : null;

  await db.execute(
    `INSERT INTO tasks (
       id, domain_id, project_id, title, description, status, priority,
       due_date, next_action, estimated_minutes, blocker_note, completed_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      id, domainId, projectId, title, description, status, priority,
      dueDate, nextAction, estimatedMinutes, blockerNote, completedAt
    ]
  );

  await db.execute(
    'INSERT INTO task_logs (id, task_id, action) VALUES ($1, $2, $3)',
    [createId('tlog'), id, 'created']
  );

  const rows = await listTasks(db, { status: 'all' });
  return rows.find((t) => t.id === id) ?? null;
}

export async function updateTask(db, id, payload) {
  const title = normalizeTitle(payload.title);
  const description = normalizeOptional(payload.description, 2000, 'Deskripsi');
  const status = normalizeStatus(payload.status);
  const priority = normalizePriority(payload.priority);
  const dueDate = normalizeDate(payload.dueDate);
  const nextAction = normalizeOptional(payload.nextAction, 240, 'Langkah berikutnya');
  const estimatedMinutes = normalizeMinutes(payload.estimatedMinutes);
  const blockerNote = normalizeOptional(payload.blockerNote, 500, 'Catatan hambatan');
  const domainId = payload.domainId || null;
  const projectId = payload.projectId || null;

  const existing = await db.select('SELECT status, completed_at FROM tasks WHERE id = $1', [id]);
  if (!existing.length) throw new Error('Tugas tidak ditemukan.');

  const prevStatus = existing[0].status;
  let completedAt = existing[0].completed_at;
  if (status === 'done' && !completedAt) {
    completedAt = new Date().toISOString();
  } else if (status !== 'done') {
    completedAt = null;
  }

  await db.execute(
    `UPDATE tasks
     SET domain_id = $1, project_id = $2, title = $3, description = $4,
         status = $5, priority = $6, due_date = $7, next_action = $8,
         estimated_minutes = $9, blocker_note = $10, completed_at = $11,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $12`,
    [
      domainId, projectId, title, description, status, priority,
      dueDate, nextAction, estimatedMinutes, blockerNote, completedAt, id
    ]
  );

  const action = prevStatus !== status ? `status_changed:${status}` : 'updated';
  await db.execute(
    'INSERT INTO task_logs (id, task_id, action) VALUES ($1, $2, $3)',
    [createId('tlog'), id, action]
  );

  const rows = await listTasks(db, { status: 'all' });
  return rows.find((t) => t.id === id) ?? null;
}

export async function setTaskStatus(db, id, status) {
  const safeStatus = normalizeStatus(status);
  const completedAt = safeStatus === 'done' ? new Date().toISOString() : null;

  await db.execute(
    `UPDATE tasks
     SET status = $1, completed_at = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3`,
    [safeStatus, completedAt, id]
  );
  await db.execute(
    'INSERT INTO task_logs (id, task_id, action) VALUES ($1, $2, $3)',
    [createId('tlog'), id, `status_changed:${safeStatus}`]
  );
}

export async function getTaskLogs(db, taskId) {
  return db.select(
    'SELECT id, action, created_at FROM task_logs WHERE task_id = $1 ORDER BY created_at DESC, rowid DESC',
    [taskId]
  );
}

export async function deleteTask(db, id) {
  await db.execute('DELETE FROM tasks WHERE id = $1', [id]);
}
