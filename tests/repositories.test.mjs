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

import {
  createProject,
  deleteProject,
  getProjectTaskCount,
  listProjects,
  setProjectStatus,
  updateProject
} from '../src/core/repositories/projects.js';
import {
  createTask,
  deleteTask,
  getTaskLogs,
  listTasks,
  setTaskStatus,
  updateTask
} from '../src/core/repositories/tasks.js';

test('project repository tracks progress from tasks and safely unlinks on delete', async () => {
  const { sqlite, db } = await setupDb();

  await assert.rejects(() => createProject(db, { title: '   ' }));
  await assert.rejects(() => createProject(db, { title: 'Bad date', deadline: '01-01-2027' }));

  const prj = await createProject(db, {
    title: 'Bangun An-Nizam OS',
    description: 'Aplikasi offline',
    domainId: 'dom-skill',
    deadline: '2027-03-01'
  });
  assert.equal(prj.total_tasks, 0);
  assert.equal(prj.done_tasks, 0);

  const t1 = await createTask(db, { title: 'Desain skema', projectId: prj.id, status: 'done' });
  await createTask(db, { title: 'Buat UI tugas', projectId: prj.id, status: 'in_progress' });

  let rows = await listProjects(db, { status: 'active' });
  assert.equal(rows[0].total_tasks, 2);
  assert.equal(rows[0].done_tasks, 1);

  await updateProject(db, prj.id, {
    title: 'An-Nizam OS v1',
    description: 'Target rilis M1',
    domainId: 'dom-skill',
    status: 'paused',
    deadline: '2027-04-01'
  });
  await setProjectStatus(db, prj.id, 'active');
  rows = await listProjects(db, { status: 'active', domainId: 'dom-skill' });
  assert.equal(rows[0].title, 'An-Nizam OS v1');

  assert.equal(await getProjectTaskCount(db, prj.id), 2);
  await deleteProject(db, prj.id);

  const surviving = await db.select('SELECT project_id FROM tasks WHERE id = $1', [t1.id]);
  assert.equal(surviving[0].project_id, null);

  sqlite.close();
});

test('task repository handles v2 fields, logs, completed_at toggle, filters, and cascade delete', async () => {
  const { sqlite, db } = await setupDb();

  await assert.rejects(() => createTask(db, { title: '' }));
  await assert.rejects(() => createTask(db, { title: 'Bad min', estimatedMinutes: -10 }));

  const task = await createTask(db, {
    title: 'Pelajari Tauri IPC',
    description: 'Baca dokumentasi command',
    domainId: 'dom-skill',
    status: 'today',
    priority: 'high',
    dueDate: '2027-01-05',
    estimatedMinutes: 45,
    nextAction: 'Buka contoh hello world',
    blockerNote: 'Menunggu waktu luang'
  });

  assert.equal(task.estimated_minutes, 45);
  assert.equal(task.next_action, 'Buka contoh hello world');
  assert.equal(task.completed_at, null);

  await setTaskStatus(db, task.id, 'done');
  let fetched = await listTasks(db, { status: 'done', domainId: 'dom-skill' });
  assert.equal(fetched.length, 1);
  assert.ok(fetched[0].completed_at);

  await updateTask(db, task.id, {
    title: 'Pelajari Tauri IPC & SQL',
    description: 'Update catatan',
    domainId: 'dom-skill',
    status: 'in_progress',
    priority: 'normal',
    dueDate: '2027-01-06',
    estimatedMinutes: 60,
    nextAction: 'Uji capability',
    blockerNote: ''
  });
  fetched = await listTasks(db, { status: 'active' });
  assert.equal(fetched[0].completed_at, null);
  assert.equal(fetched[0].title, 'Pelajari Tauri IPC & SQL');

  const logs = await getTaskLogs(db, task.id);
  assert.deepEqual(
    logs.map((l) => l.action),
    ['status_changed:in_progress', 'status_changed:done', 'created']
  );

  await deleteTask(db, task.id);
  const afterDeleteLogs = await getTaskLogs(db, task.id);
  assert.equal(afterDeleteLogs.length, 0);

  sqlite.close();
});
