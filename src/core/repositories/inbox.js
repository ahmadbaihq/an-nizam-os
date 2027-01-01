import { createId } from '../ids.js';

function normalizeTitle(title) {
  const clean = String(title ?? '').trim();
  if (!clean) throw new Error('Judul item Inbox tidak boleh kosong.');
  if (clean.length > 160) throw new Error('Judul maksimal 160 karakter.');
  return clean;
}

function normalizeNote(note) {
  const clean = String(note ?? '').trim();
  if (clean.length > 2000) throw new Error('Catatan maksimal 2000 karakter.');
  return clean || null;
}

export async function listInboxItems(db, { filter = 'pending' } = {}) {
  if (filter === 'pending') {
    return db.select(
      `SELECT id, title, note, processed_at, created_at
       FROM inbox_items
       WHERE processed_at IS NULL
       ORDER BY created_at DESC, rowid DESC`
    );
  }
  if (filter === 'processed') {
    return db.select(
      `SELECT id, title, note, processed_at, created_at
       FROM inbox_items
       WHERE processed_at IS NOT NULL
       ORDER BY processed_at DESC, rowid DESC`
    );
  }
  return db.select(
    `SELECT id, title, note, processed_at, created_at
     FROM inbox_items
     ORDER BY CASE WHEN processed_at IS NULL THEN 0 ELSE 1 END, created_at DESC, rowid DESC`
  );
}

export async function createInboxItem(db, { title, note = '' }) {
  const cleanTitle = normalizeTitle(title);
  const cleanNote = normalizeNote(note);
  const id = createId('inb');

  await db.execute(
    'INSERT INTO inbox_items (id, title, note) VALUES ($1, $2, $3)',
    [id, cleanTitle, cleanNote]
  );

  const created = await db.select(
    'SELECT id, title, note, processed_at, created_at FROM inbox_items WHERE id = $1',
    [id]
  );
  return created[0];
}

export async function updateInboxItem(db, id, { title, note = '' }) {
  const cleanTitle = normalizeTitle(title);
  const cleanNote = normalizeNote(note);

  await db.execute(
    'UPDATE inbox_items SET title = $1, note = $2 WHERE id = $3',
    [cleanTitle, cleanNote, id]
  );

  const updated = await db.select(
    'SELECT id, title, note, processed_at, created_at FROM inbox_items WHERE id = $1',
    [id]
  );
  return updated[0] ?? null;
}

export async function setInboxProcessed(db, id, processed) {
  if (processed) {
    await db.execute(
      'UPDATE inbox_items SET processed_at = CURRENT_TIMESTAMP WHERE id = $1',
      [id]
    );
  } else {
    await db.execute(
      'UPDATE inbox_items SET processed_at = NULL WHERE id = $1',
      [id]
    );
  }
}

export async function convertInboxToTask(db, inboxId, { domainId = null, priority = 'normal', status = 'next' } = {}) {
  const rows = await db.select(
    'SELECT id, title, note, processed_at FROM inbox_items WHERE id = $1',
    [inboxId]
  );
  if (!rows.length) throw new Error('Item Inbox tidak ditemukan.');
  const item = rows[0];
  if (item.processed_at) {
    throw new Error('Item Inbox ini sudah diproses.');
  }

  const allowedPriorities = new Set(['low', 'normal', 'high']);
  const allowedStatuses = new Set(['inbox', 'next', 'today', 'in_progress']);
  const safePriority = allowedPriorities.has(priority) ? priority : 'normal';
  const safeStatus = allowedStatuses.has(status) ? status : 'next';
  const taskId = createId('task');
  const logId = createId('tlog');

  await db.execute(
    `INSERT INTO tasks (id, domain_id, title, description, status, priority)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [taskId, domainId || null, item.title, item.note || null, safeStatus, safePriority]
  );
  await db.execute(
    'INSERT INTO task_logs (id, task_id, action) VALUES ($1, $2, $3)',
    [logId, taskId, 'created_from_inbox']
  );
  await db.execute(
    'UPDATE inbox_items SET processed_at = CURRENT_TIMESTAMP WHERE id = $1',
    [inboxId]
  );

  return taskId;
}

export async function deleteInboxItem(db, id) {
  await db.execute('DELETE FROM inbox_items WHERE id = $1', [id]);
}
