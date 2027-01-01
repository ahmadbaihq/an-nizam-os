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

import {
  computeDurationMinutes,
  createActivityLog,
  createScheduleFromTemplate,
  createTemplate,
  deleteSchedule,
  deleteTemplate,
  listActivityLogs,
  listSchedules,
  listTemplates,
  logActualFromSchedule,
  setScheduleStatus,
  setTemplateActive,
  updateActivityLog,
  updateSchedule,
  updateTemplate
} from '../src/core/repositories/activities.js';

test('computeDurationMinutes calculates HH:MM differences safely', () => {
  assert.equal(computeDurationMinutes('19:15', '20:00'), 45);
  assert.equal(computeDurationMinutes('08:00', '08:00'), 0);
  assert.equal(computeDurationMinutes('21:00', '20:00'), null);
  assert.equal(computeDurationMinutes('', '20:00'), null);
});

test('activities repository keeps templates, schedules, and actual logs strictly independent', async () => {
  const { sqlite, db } = await setupDb();

  await assert.rejects(() => createTemplate(db, { title: '' }));
  await assert.rejects(() => createActivityLog(db, { title: 'Bad time', logDate: '2027-01-04', actualStart: '25:00' }));

  // Layer 1: Template
  const tpl = await createTemplate(db, {
    title: 'Belajar programming',
    domainId: 'dom-skill',
    estimatedMinutes: 60,
    description: 'Fokus dokumentasi'
  });
  assert.equal(tpl.is_active, 1);

  // Layer 2: Schedule created from template with overridden time/duration
  const sch = await createScheduleFromTemplate(db, tpl.id, {
    scheduledDate: '2027-01-04',
    startTime: '19:00',
    plannedMinutes: 90,
    recurrence: 'weekly'
  });
  await updateSchedule(db, sch.id, {
    domainId: 'dom-skill',
    title: 'Belajar Rust dasar',
    scheduledDate: '2027-01-04',
    startTime: '19:00',
    plannedMinutes: 90,
    recurrence: 'weekly',
    status: 'planned',
    notes: 'Sesi Senin'
  });
  // Template MUST remain unchanged
  const tplCheck = await listTemplates(db);
  assert.equal(tplCheck[0].title, 'Belajar programming');
  assert.equal(tplCheck[0].estimated_minutes, 60);

  // Layer 3: Actual log from schedule (different time & auto-calculated duration)
  const log = await logActualFromSchedule(db, sch.id, {
    actualStart: '19:15',
    actualEnd: '20:00',
    notes: 'Belajar ownership'
  });
  assert.equal(log.actual_minutes, 45);
  assert.equal(log.is_spontaneous, 0);
  assert.equal(log.planned_start, '19:00');
  assert.equal(log.planned_minutes, 90);

  // Schedule MUST remain unchanged after logging actual execution
  const schCheck = await listSchedules(db, { date: '2027-01-04' });
  assert.equal(schCheck[0].start_time, '19:00');
  assert.equal(schCheck[0].planned_minutes, 90);
  assert.equal(schCheck[0].log_count, 1);

  await setScheduleStatus(db, sch.id, 'postponed');
  await updateTemplate(db, tpl.id, { title: 'Belajar sistem', domainId: 'dom-skill', estimatedMinutes: 75, description: '' });
  await setTemplateActive(db, tpl.id, false);
  assert.equal((await listTemplates(db, { includeHidden: false })).length, 0);

  // Spontaneous log without schedule or template
  const spont = await createActivityLog(db, {
    title: 'Membantu teman kamar',
    domainId: 'dom-sosial',
    logDate: '2027-01-04',
    actualMinutes: 25,
    isSpontaneous: true,
    notes: 'Merapikan rak buku'
  });
  assert.equal(spont.schedule_id, null);
  assert.equal(spont.is_spontaneous, 1);

  await updateActivityLog(db, spont.id, {
    domainId: 'dom-sosial',
    title: 'Membantu teman kamar',
    logDate: '2027-01-04',
    actualStart: '21:00',
    actualEnd: '21:30',
    actualMinutes: '',
    notes: 'Selesai rapi'
  });
  const spontRows = await listActivityLogs(db, { type: 'spontaneous' });
  assert.equal(spontRows[0].actual_minutes, 30);

  // Deleting template & schedule must keep actual logs intact (ON DELETE SET NULL)
  await deleteSchedule(db, sch.id);
  await deleteTemplate(db, tpl.id);
  const allLogs = await listActivityLogs(db);
  assert.equal(allLogs.length, 2);

  sqlite.close();
});
