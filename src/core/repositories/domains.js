import { createId, slugify } from '../ids.js';

function normalizeName(name) {
  const clean = String(name ?? '').trim();
  if (!clean) throw new Error('Nama domain tidak boleh kosong.');
  if (clean.length > 60) throw new Error('Nama domain maksimal 60 karakter.');
  return clean;
}

function normalizeDescription(description) {
  const clean = String(description ?? '').trim();
  if (clean.length > 200) throw new Error('Deskripsi maksimal 200 karakter.');
  return clean || null;
}

async function ensureUniqueSlug(db, rawName, excludeId = null) {
  const base = slugify(rawName);
  let candidate = base;
  let suffix = 2;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = excludeId
      ? await db.select('SELECT id FROM domains WHERE slug = $1 AND id != $2', [candidate, excludeId])
      : await db.select('SELECT id FROM domains WHERE slug = $1', [candidate]);
    if (!rows.length) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export async function listDomains(db, { includeHidden = true } = {}) {
  if (includeHidden) {
    return db.select(
      `SELECT id, slug, name, description, sort_order, is_active, created_at, updated_at
       FROM domains
       ORDER BY sort_order ASC, name ASC`
    );
  }
  return db.select(
    `SELECT id, slug, name, description, sort_order, is_active, created_at, updated_at
     FROM domains
     WHERE is_active = 1
     ORDER BY sort_order ASC, name ASC`
  );
}

export async function createDomain(db, { name, description = '' }) {
  const cleanName = normalizeName(name);
  const cleanDesc = normalizeDescription(description);
  const slug = await ensureUniqueSlug(db, cleanName);
  const maxRows = await db.select('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM domains');
  const nextOrder = Number(maxRows[0]?.max_order ?? 0) + 1;
  const id = createId('dom');

  await db.execute(
    `INSERT INTO domains (id, slug, name, description, sort_order, is_active)
     VALUES ($1, $2, $3, $4, $5, 1)`,
    [id, slug, cleanName, cleanDesc, nextOrder]
  );

  const created = await db.select(
    `SELECT id, slug, name, description, sort_order, is_active, created_at, updated_at
     FROM domains WHERE id = $1`,
    [id]
  );
  return created[0];
}

export async function updateDomain(db, id, { name, description = '' }) {
  const cleanName = normalizeName(name);
  const cleanDesc = normalizeDescription(description);
  const slug = await ensureUniqueSlug(db, cleanName, id);

  await db.execute(
    `UPDATE domains
     SET name = $1, slug = $2, description = $3, updated_at = CURRENT_TIMESTAMP
     WHERE id = $4`,
    [cleanName, slug, cleanDesc, id]
  );

  const updated = await db.select(
    `SELECT id, slug, name, description, sort_order, is_active, created_at, updated_at
     FROM domains WHERE id = $1`,
    [id]
  );
  return updated[0] ?? null;
}

export async function setDomainActive(db, id, isActive) {
  const flag = isActive ? 1 : 0;
  await db.execute(
    'UPDATE domains SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [flag, id]
  );
}

export async function moveDomain(db, id, direction) {
  const rows = await listDomains(db, { includeHidden: true });
  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) return false;

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= rows.length) return false;

  const reordered = [...rows];
  const [moved] = reordered.splice(index, 1);
  reordered.splice(targetIndex, 0, moved);

  for (let i = 0; i < reordered.length; i += 1) {
    const newOrder = i + 1;
    if (reordered[i].sort_order !== newOrder) {
      await db.execute(
        'UPDATE domains SET sort_order = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [newOrder, reordered[i].id]
      );
    }
  }
  return true;
}

export async function getDomainUsageCount(db, id) {
  const taskRows = await db.select('SELECT COUNT(*) AS cnt FROM tasks WHERE domain_id = $1', [id]);
  const projectRows = await db.select('SELECT COUNT(*) AS cnt FROM projects WHERE domain_id = $1', [id]);
  const templateRows = await db.select('SELECT COUNT(*) AS cnt FROM activity_templates WHERE domain_id = $1', [id]);
  const scheduleRows = await db.select('SELECT COUNT(*) AS cnt FROM activity_schedules WHERE domain_id = $1', [id]);
  const logRows = await db.select('SELECT COUNT(*) AS cnt FROM activity_logs WHERE domain_id = $1', [id]);
  return {
    tasks: Number(taskRows[0]?.cnt ?? 0),
    projects: Number(projectRows[0]?.cnt ?? 0),
    templates: Number(templateRows[0]?.cnt ?? 0),
    schedules: Number(scheduleRows[0]?.cnt ?? 0),
    logs: Number(logRows[0]?.cnt ?? 0)
  };
}

export async function deleteDomain(db, id) {
  await db.execute('DELETE FROM domains WHERE id = $1', [id]);
}
