import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createDomain,
  deleteDomain,
  getDomainUsageCount,
  listDomains,
  moveDomain,
  setDomainActive,
  updateDomain
} from '../src/core/repositories/domains.js';
import {
  convertInboxToTask,
  createInboxItem,
  deleteInboxItem,
  listInboxItems,
  setInboxProcessed,
  updateInboxItem
} from '../src/core/repositories/inbox.js';
import { setupMigratedDb as setupDb } from './helpers/sqlite-test-db.mjs';

test('domain repository supports full CRUD, unique slug, hide, reorder, and safe delete', async () => {
  const { sqlite, db } = await setupDb();

  await assert.rejects(() => createDomain(db, { name: '   ' }));

  const d1 = await createDomain(db, { name: 'Skill', description: 'Skill tambahan' });
  assert.equal(d1.slug, 'skill-2');
  assert.equal(d1.is_active, 1);

  const renamed = await updateDomain(db, d1.id, { name: 'Karya', description: 'Portofolio' });
  assert.equal(renamed.name, 'Karya');
  assert.equal(renamed.slug, 'karya');

  await setDomainActive(db, d1.id, false);
  const visible = await listDomains(db, { includeHidden: false });
  assert.equal(visible.length, 6);
  const all = await listDomains(db, { includeHidden: true });
  assert.equal(all.length, 7);

  // Move last domain up one slot
  await moveDomain(db, d1.id, 'up');
  const afterMove = await listDomains(db, { includeHidden: true });
  assert.equal(afterMove[5].id, d1.id);

  await db.execute('INSERT INTO tasks (id, domain_id, title) VALUES ($1, $2, $3)', ['t-dom', d1.id, 'Tugas karya']);
  const usage = await getDomainUsageCount(db, d1.id);
  assert.equal(usage.tasks, 1);

  await deleteDomain(db, d1.id);
  const orphan = await db.select('SELECT domain_id FROM tasks WHERE id = $1', ['t-dom']);
  assert.equal(orphan[0].domain_id, null);

  sqlite.close();
});

test('inbox repository supports capture, filter, edit, process toggle, convert to task, and delete', async () => {
  const { sqlite, db } = await setupDb();

  await assert.rejects(() => createInboxItem(db, { title: '' }));

  const item = await createInboxItem(db, { title: 'Beli buku Rust', note: 'Cari edisi terbaru' });
  await updateInboxItem(db, item.id, { title: 'Pelajari buku Rust', note: 'Bab kepemilikan' });

  let pending = await listInboxItems(db, { filter: 'pending' });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].title, 'Pelajari buku Rust');

  const taskId = await convertInboxToTask(db, item.id, {
    domainId: 'dom-skill',
    priority: 'high',
    status: 'today'
  });

  // Double convert must fail cleanly
  await assert.rejects(() => convertInboxToTask(db, item.id));

  pending = await listInboxItems(db, { filter: 'pending' });
  assert.equal(pending.length, 0);
  const processed = await listInboxItems(db, { filter: 'processed' });
  assert.equal(processed.length, 1);

  const createdTask = await db.select(
    'SELECT domain_id, title, description, priority, status FROM tasks WHERE id = $1',
    [taskId]
  );
  assert.deepEqual(
    { ...createdTask[0] },
    {
      domain_id: 'dom-skill',
      title: 'Pelajari buku Rust',
      description: 'Bab kepemilikan',
      priority: 'high',
      status: 'today'
    }
  );

  const logs = await db.select('SELECT action FROM task_logs WHERE task_id = $1', [taskId]);
  assert.equal(logs[0].action, 'created_from_inbox');

  await setInboxProcessed(db, item.id, false);
  pending = await listInboxItems(db, { filter: 'pending' });
  assert.equal(pending.length, 1);

  await deleteInboxItem(db, item.id);
  const all = await listInboxItems(db, { filter: 'all' });
  assert.equal(all.length, 0);

  sqlite.close();
});
