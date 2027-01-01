import { createId } from '../ids.js';

export const SCHEDULE_STATUSES = ['planned', 'running', 'done', 'postponed', 'cancelled'];
export const SCHEDULE_RECURRENCES = ['none', 'daily', 'weekly'];

export function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDurationMinutes(startTime, endTime) {
  if (!startTime || !endTime) return null;
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) return null;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const diff = (eh * 60 + em) - (sh * 60 + sm);
  return diff >= 0 ? diff : null;
}

function normalizeTitle(title, label = 'Judul kegiatan') {
  const clean = String(title ?? '').trim();
  if (!clean) throw new Error(`${label} tidak boleh kosong.`);
  if (clean.length > 160) throw new Error(`${label} maksimal 160 karakter.`);
  return clean;
}

function normalizeOptional(text, maxLen, label) {
  const clean = String(text ?? '').trim();
  if (clean.length > maxLen) throw new Error(`${label} maksimal ${maxLen} karakter.`);
  return clean || null;
}

function normalizeDate(dateStr, { required = false, label = 'Tanggal' } = {}) {
  const clean = String(dateStr ?? '').trim();
  if (!clean) {
    if (required) throw new Error(`${label} wajib diisi.`);
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error(`Format ${label.toLowerCase()} harus YYYY-MM-DD.`);
  }
  return clean;
}

function normalizeTime(timeStr, label = 'Jam') {
  const clean = String(timeStr ?? '').trim();
  if (!clean) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean)) {
    throw new Error(`Format ${label.toLowerCase()} harus HH:MM (00:00–23:59).`);
  }
  return clean;
}

function normalizeMinutes(val, label = 'Durasi') {
  if (val === '' || val === null || val === undefined) return null;
  const num = Number(val);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    throw new Error(`${label} harus bilangan bulat ≥ 0 menit.`);
  }
  return num;
}

// ---------------------------------------------------------------------------
// Layer 1: Activity Templates (reusable definitions)
// ---------------------------------------------------------------------------

export async function listTemplates(db, { includeHidden = true, domainId = '' } = {}) {
  const conditions = [];
  const params = [];

  if (!includeHidden) {
    conditions.push('t.is_active = 1');
  }
  if (domainId) {
    params.push(domainId);
    conditions.push(`t.domain_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.select(
    `SELECT
       t.id, t.domain_id, d.name AS domain_name, t.title, t.description,
       t.estimated_minutes, t.is_active, t.created_at, t.updated_at
     FROM activity_templates t
     LEFT JOIN domains d ON d.id = t.domain_id
     ${where}
     ORDER BY t.is_active DESC, t.title ASC`,
    params
  );
}

export async function createTemplate(db, payload) {
  const title = normalizeTitle(payload.title, 'Judul template');
  const description = normalizeOptional(payload.description, 1000, 'Deskripsi');
  const estimatedMinutes = normalizeMinutes(payload.estimatedMinutes, 'Durasi perkiraan');
  const domainId = payload.domainId || null;
  const id = createId('tpl');

  await db.execute(
    `INSERT INTO activity_templates (id, domain_id, title, description, estimated_minutes, is_active)
     VALUES ($1, $2, $3, $4, $5, 1)`,
    [id, domainId, title, description, estimatedMinutes]
  );
  const rows = await listTemplates(db, { includeHidden: true });
  return rows.find((r) => r.id === id) ?? null;
}

export async function updateTemplate(db, id, payload) {
  const title = normalizeTitle(payload.title, 'Judul template');
  const description = normalizeOptional(payload.description, 1000, 'Deskripsi');
  const estimatedMinutes = normalizeMinutes(payload.estimatedMinutes, 'Durasi perkiraan');
  const domainId = payload.domainId || null;

  await db.execute(
    `UPDATE activity_templates
     SET domain_id = $1, title = $2, description = $3, estimated_minutes = $4, updated_at = CURRENT_TIMESTAMP
     WHERE id = $5`,
    [domainId, title, description, estimatedMinutes, id]
  );
  const rows = await listTemplates(db, { includeHidden: true });
  return rows.find((r) => r.id === id) ?? null;
}

export async function setTemplateActive(db, id, isActive) {
  await db.execute(
    'UPDATE activity_templates SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [isActive ? 1 : 0, id]
  );
}

export async function deleteTemplate(db, id) {
  await db.execute('DELETE FROM activity_templates WHERE id = $1', [id]);
}

// ---------------------------------------------------------------------------
// Layer 2: Activity Schedules (planned time slots)
// ---------------------------------------------------------------------------

export async function listSchedules(db, { date = '', status = 'all', domainId = '' } = {}) {
  const conditions = [];
  const params = [];

  if (date) {
    params.push(date);
    conditions.push(`s.scheduled_date = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`s.status = $${params.length}`);
  }
  if (domainId) {
    params.push(domainId);
    conditions.push(`s.domain_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.select(
    `SELECT
       s.id, s.template_id, s.domain_id, d.name AS domain_name,
       s.title, s.scheduled_date, s.start_time, s.planned_minutes,
       s.recurrence, s.status, s.notes, s.created_at, s.updated_at,
       (SELECT COUNT(*) FROM activity_logs l WHERE l.schedule_id = s.id) AS log_count
     FROM activity_schedules s
     LEFT JOIN domains d ON d.id = s.domain_id
     ${where}
     ORDER BY
       s.scheduled_date ASC,
       CASE WHEN s.start_time IS NULL THEN 1 ELSE 0 END,
       s.start_time ASC,
       s.created_at ASC`,
    params
  );
}

export async function createSchedule(db, payload) {
  const title = normalizeTitle(payload.title, 'Judul jadwal');
  const scheduledDate = normalizeDate(payload.scheduledDate, { required: true, label: 'Tanggal jadwal' });
  const startTime = normalizeTime(payload.startTime, 'Jam mulai');
  const plannedMinutes = normalizeMinutes(payload.plannedMinutes, 'Durasi rencana');
  const recurrence = payload.recurrence || 'none';
  if (!SCHEDULE_RECURRENCES.includes(recurrence)) throw new Error('Aturan pengulangan tidak valid.');
  const status = payload.status || 'planned';
  if (!SCHEDULE_STATUSES.includes(status)) throw new Error('Status jadwal tidak valid.');
  const notes = normalizeOptional(payload.notes, 1000, 'Catatan jadwal');
  const domainId = payload.domainId || null;
  const templateId = payload.templateId || null;
  const id = createId('sch');

  await db.execute(
    `INSERT INTO activity_schedules (
       id, template_id, domain_id, title, scheduled_date, start_time,
       planned_minutes, recurrence, status, notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [id, templateId, domainId, title, scheduledDate, startTime, plannedMinutes, recurrence, status, notes]
  );

  const rows = await listSchedules(db, { date: scheduledDate });
  return rows.find((r) => r.id === id) ?? null;
}

export async function createScheduleFromTemplate(db, templateId, overrides = {}) {
  const rows = await db.select(
    'SELECT id, domain_id, title, estimated_minutes, description FROM activity_templates WHERE id = $1',
    [templateId]
  );
  if (!rows.length) throw new Error('Template kegiatan tidak ditemukan.');
  const tpl = rows[0];

  return createSchedule(db, {
    templateId: tpl.id,
    domainId: overrides.domainId !== undefined ? overrides.domainId : tpl.domain_id,
    title: overrides.title || tpl.title,
    scheduledDate: overrides.scheduledDate,
    startTime: overrides.startTime ?? '',
    plannedMinutes: overrides.plannedMinutes !== undefined && overrides.plannedMinutes !== ''
      ? overrides.plannedMinutes
      : tpl.estimated_minutes,
    recurrence: overrides.recurrence || 'none',
    status: overrides.status || 'planned',
    notes: overrides.notes !== undefined ? overrides.notes : (tpl.description || '')
  });
}

export async function updateSchedule(db, id, payload) {
  const title = normalizeTitle(payload.title, 'Judul jadwal');
  const scheduledDate = normalizeDate(payload.scheduledDate, { required: true, label: 'Tanggal jadwal' });
  const startTime = normalizeTime(payload.startTime, 'Jam mulai');
  const plannedMinutes = normalizeMinutes(payload.plannedMinutes, 'Durasi rencana');
  const recurrence = payload.recurrence || 'none';
  if (!SCHEDULE_RECURRENCES.includes(recurrence)) throw new Error('Aturan pengulangan tidak valid.');
  const status = payload.status || 'planned';
  if (!SCHEDULE_STATUSES.includes(status)) throw new Error('Status jadwal tidak valid.');
  const notes = normalizeOptional(payload.notes, 1000, 'Catatan jadwal');
  const domainId = payload.domainId || null;

  await db.execute(
    `UPDATE activity_schedules
     SET domain_id = $1, title = $2, scheduled_date = $3, start_time = $4,
         planned_minutes = $5, recurrence = $6, status = $7, notes = $8,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $9`,
    [domainId, title, scheduledDate, startTime, plannedMinutes, recurrence, status, notes, id]
  );

  const rows = await listSchedules(db, { date: scheduledDate });
  return rows.find((r) => r.id === id) ?? null;
}

export async function setScheduleStatus(db, id, status) {
  if (!SCHEDULE_STATUSES.includes(status)) throw new Error('Status jadwal tidak valid.');
  await db.execute(
    'UPDATE activity_schedules SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [status, id]
  );
}

export async function deleteSchedule(db, id) {
  await db.execute('DELETE FROM activity_schedules WHERE id = $1', [id]);
}

// ---------------------------------------------------------------------------
// Layer 3: Activity Logs (actual & spontaneous records — never overwrites plans)
// ---------------------------------------------------------------------------

export async function listActivityLogs(db, { date = '', domainId = '', type = 'all' } = {}) {
  const conditions = [];
  const params = [];

  if (date) {
    params.push(date);
    conditions.push(`l.log_date = $${params.length}`);
  }
  if (domainId) {
    params.push(domainId);
    conditions.push(`l.domain_id = $${params.length}`);
  }
  if (type === 'spontaneous') {
    conditions.push('l.is_spontaneous = 1');
  } else if (type === 'scheduled') {
    conditions.push('l.is_spontaneous = 0');
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.select(
    `SELECT
       l.id, l.schedule_id, l.template_id, l.domain_id, d.name AS domain_name,
       l.title, l.log_date, l.actual_start, l.actual_end, l.actual_minutes,
       l.is_spontaneous, l.notes, l.created_at,
       s.scheduled_date AS planned_date,
       s.start_time AS planned_start,
       s.planned_minutes AS planned_minutes
     FROM activity_logs l
     LEFT JOIN domains d ON d.id = l.domain_id
     LEFT JOIN activity_schedules s ON s.id = l.schedule_id
     ${where}
     ORDER BY
       l.log_date DESC,
       CASE WHEN l.actual_start IS NULL THEN 1 ELSE 0 END,
       l.actual_start DESC,
       l.created_at DESC`,
    params
  );
}

export async function createActivityLog(db, payload) {
  const title = normalizeTitle(payload.title, 'Judul aktivitas aktual');
  const logDate = normalizeDate(payload.logDate, { required: true, label: 'Tanggal aktivitas' });
  const actualStart = normalizeTime(payload.actualStart, 'Jam mulai aktual');
  const actualEnd = normalizeTime(payload.actualEnd, 'Jam selesai aktual');
  let actualMinutes = normalizeMinutes(payload.actualMinutes, 'Durasi aktual');
  if (actualMinutes === null && actualStart && actualEnd) {
    actualMinutes = computeDurationMinutes(actualStart, actualEnd);
  }
  const notes = normalizeOptional(payload.notes, 2000, 'Catatan pelaksanaan');
  const scheduleId = payload.scheduleId || null;
  const templateId = payload.templateId || null;
  const domainId = payload.domainId || null;
  const isSpontaneous = payload.isSpontaneous ? 1 : 0;
  const id = createId('alog');

  await db.execute(
    `INSERT INTO activity_logs (
       id, schedule_id, template_id, domain_id, title, log_date,
       actual_start, actual_end, actual_minutes, is_spontaneous, notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [id, scheduleId, templateId, domainId, title, logDate, actualStart, actualEnd, actualMinutes, isSpontaneous, notes]
  );

  const rows = await listActivityLogs(db, { date: logDate });
  return rows.find((r) => r.id === id) ?? null;
}

/**
 * Records actual execution linked to a planned schedule WITHOUT modifying
 * the schedule or its source template.
 */
export async function logActualFromSchedule(db, scheduleId, overrides = {}) {
  const rows = await db.select(
    'SELECT id, template_id, domain_id, title, scheduled_date, start_time, planned_minutes FROM activity_schedules WHERE id = $1',
    [scheduleId]
  );
  if (!rows.length) throw new Error('Jadwal tidak ditemukan.');
  const sch = rows[0];

  return createActivityLog(db, {
    scheduleId: sch.id,
    templateId: sch.template_id,
    domainId: sch.domain_id,
    title: overrides.title || sch.title,
    logDate: overrides.logDate || sch.scheduled_date,
    actualStart: overrides.actualStart ?? '',
    actualEnd: overrides.actualEnd ?? '',
    actualMinutes: overrides.actualMinutes !== undefined && overrides.actualMinutes !== ''
      ? overrides.actualMinutes
      : '',
    isSpontaneous: false,
    notes: overrides.notes ?? ''
  });
}

export async function updateActivityLog(db, id, payload) {
  const title = normalizeTitle(payload.title, 'Judul aktivitas aktual');
  const logDate = normalizeDate(payload.logDate, { required: true, label: 'Tanggal aktivitas' });
  const actualStart = normalizeTime(payload.actualStart, 'Jam mulai aktual');
  const actualEnd = normalizeTime(payload.actualEnd, 'Jam selesai aktual');
  let actualMinutes = normalizeMinutes(payload.actualMinutes, 'Durasi aktual');
  if (actualMinutes === null && actualStart && actualEnd) {
    actualMinutes = computeDurationMinutes(actualStart, actualEnd);
  }
  const notes = normalizeOptional(payload.notes, 2000, 'Catatan pelaksanaan');
  const domainId = payload.domainId || null;

  await db.execute(
    `UPDATE activity_logs
     SET domain_id = $1, title = $2, log_date = $3, actual_start = $4,
         actual_end = $5, actual_minutes = $6, notes = $7
     WHERE id = $8`,
    [domainId, title, logDate, actualStart, actualEnd, actualMinutes, notes, id]
  );

  const rows = await listActivityLogs(db, { date: logDate });
  return rows.find((r) => r.id === id) ?? null;
}

export async function deleteActivityLog(db, id) {
  await db.execute('DELETE FROM activity_logs WHERE id = $1', [id]);
}
